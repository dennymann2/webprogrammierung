/**
 * @fileoverview Stellt die Lesetexte mit Quellen sowie die getrennten
 * Quizfunktionen bereit.
 */

import { Router } from "express";
import { db } from "./db.js";
import { routeId, validateKnowledgeAnswer, validateKnowledgeQuery } from "./validators.js";
import { CARDS_PER_TRAINING, applyAnswer, pickCard, summarizeKnowledge } from "./knowledge.js";

export const knowledgeRouter = Router();

const allCards = db.prepare("SELECT * FROM knowledge_cards ORDER BY id");
const cardById = db.prepare("SELECT * FROM knowledge_cards WHERE id = ?");
const allProgress = db.prepare("SELECT * FROM knowledge_progress");
const progressByCard = db.prepare("SELECT * FROM knowledge_progress WHERE card_id = ?");
const recentAnswers = db.prepare("SELECT is_correct FROM knowledge_answers WHERE answered_at >= ?");
const trainingAnswers = db.prepare("SELECT card_id FROM knowledge_answers WHERE workout_request_id = ?");
const answerByRequest = db.prepare("SELECT card_id, choice, response_json FROM knowledge_answers WHERE request_id = ?");
const exerciseMuscle = db.prepare("SELECT muscle_group FROM exercises WHERE id = ?");
const saveProgress = db.prepare(`INSERT INTO knowledge_progress
  (card_id, box, correct_count, wrong_count, last_correct, last_answered_at, due_at)
  VALUES (@card_id, @box, @correct_count, @wrong_count, @last_correct, @last_answered_at, @due_at)
  ON CONFLICT(card_id) DO UPDATE SET box = excluded.box, correct_count = excluded.correct_count,
    wrong_count = excluded.wrong_count, last_correct = excluded.last_correct,
    last_answered_at = excluded.last_answered_at, due_at = excluded.due_at`);
const insertAnswer = db.prepare(`INSERT INTO knowledge_answers
  (card_id, exercise_id, context, workout_request_id, choice, is_correct, box_before, box_after, answered_at, request_id, response_json)
  VALUES (@card_id, @exercise_id, @context, @workout_request_id, @choice, @is_correct, @box_before, @box_after, @answered_at, @request_id, @response_json)`);

const progressMap = () => new Map(allProgress.all().map((row) => [row.card_id, row]));

/**
 * Lädt den Lernstand und begrenzt die Antwortstatistik auf 30 Tage.
 * @param {number=} now Ende des Zeitfensters in Millisekunden seit 1970.
 * @return {!Object} Zusammenfassung über alle Themen und Karten.
 */
export function knowledgeSummary(now = Date.now()) {
  const since = new Date(now - 30 * 86400000).toISOString();
  return summarizeKnowledge(allCards.all(), progressMap(), recentAnswers.all(since), now);
}

/**
 * Bereitet eine Frage für den Browser auf, ohne ihre Lösung zu verraten.
 * @param {!Object} card Vollständiger Kartendatensatz.
 * @param {(?Object|undefined)} progress Lernstand der Karte, falls vorhanden.
 * @return {!Object} Frage mit Antwortmöglichkeiten und Lernstufe.
 */
function publicCard(card, progress) {
  return {
    id: card.id,
    topic: card.topic,
    question: card.question,
    options: JSON.parse(card.options_json),
    exercise_id: card.exercise_id,
    box: progress?.box ?? null,
    is_new: !progress,
  };
}

/** Meldet Konflikte bei der Zuordnung einer Quizantwort. */
class KnowledgeError extends Error {
  /**
   * @param {number} status HTTP-Status der abgelehnten Antwort.
   * @param {!Object} errors Fehlermeldungen nach Feldpfad.
   */
  constructor(status, errors) {
    super("Ungültige Antwort");
    this.status = status;
    this.errors = errors;
  }
}

const articles = db.prepare(
  "SELECT id, topic, exercise_id, question, explanation, source, source_type FROM knowledge_cards ORDER BY id",
);
knowledgeRouter.get("/knowledge/library", (_req, res) => res.json(articles.all()));

knowledgeRouter.get("/knowledge/summary", (_req, res) => res.json(knowledgeSummary()));

knowledgeRouter.get("/knowledge/next", (req, res) => {
  const { data, errors } = validateKnowledgeQuery(req.query);
  if (Object.keys(errors).length) return res.status(400).json({ errors });
  const now = Date.now();
  const answered = data.workout_request_id ? trainingAnswers.all(data.workout_request_id).map((row) => row.card_id) : [];
  const remaining = data.context === "library" ? null : Math.max(0, CARDS_PER_TRAINING - answered.length);
  const progress = progressMap();
  const card =
    remaining === 0
      ? null
      : pickCard(allCards.all(), progress, {
          exerciseId: data.exercise_id,
          muscleGroup: data.exercise_id ? (exerciseMuscle.get(data.exercise_id)?.muscle_group ?? null) : null,
          context: data.context,
          exclude: [...data.exclude, ...answered],
          now,
        });
  res.json({
    card: card ? publicCard(card, progress.get(card.id)) : null,
    due_count: knowledgeSummary(now).due,
    remaining_in_training: remaining,
  });
});

/**
 * Prüft das Trainingslimit und speichert Antwort und Lernstand zusammen. Eine
 * identische Wiederholung liefert das ursprüngliche Ergebnis.
 * @param {!Object} card Karte aus der Datenbank.
 * @param {!Object} data Geprüfte Antwort samt Anfrage-ID.
 * @param {string} answeredAt Antwortzeit als ISO-Zeitstempel.
 * @return {{response: !Object, replay: boolean}} Ergebnis und Kennzeichen für
 *     eine Wiederholung.
 * @throws {Error} Bei einem Konflikt mit einer früheren Antwort oder bei
 *     erreichtem Trainingslimit.
 */
const recordAnswer = db.transaction((card, data, answeredAt) => {
  const previous = answerByRequest.get(data.request_id);
  if (previous) {
    if (previous.card_id !== card.id || previous.choice !== data.choice)
      throw new KnowledgeError(409, {
        request_id: "Diese Anfrage-ID wurde bereits mit einer anderen Antwort verwendet.",
      });
    return { response: JSON.parse(previous.response_json), replay: true };
  }
  if (data.workout_request_id) {
    const answered = trainingAnswers.all(data.workout_request_id).map((row) => row.card_id);
    if (answered.includes(card.id))
      throw new KnowledgeError(409, { card: "Diese Karte wurde in diesem Training bereits beantwortet." });
    if (answered.length >= CARDS_PER_TRAINING)
      throw new KnowledgeError(409, {
        card: `Pro Training werden höchstens ${CARDS_PER_TRAINING} Pausenkarten gewertet.`,
      });
  }
  const before = progressByCard.get(card.id) ?? null;
  const correct = data.choice === card.correct_index;
  const after = applyAnswer(before, correct, answeredAt);
  saveProgress.run({ card_id: card.id, ...after });
  const response = {
    card_id: card.id,
    correct,
    correct_choice: card.correct_index,
    explanation: card.explanation,
    source: card.source,
    source_type: card.source_type,
    box_before: before?.box ?? null,
    box_after: after.box,
    due_at: after.due_at,
    summary: knowledgeSummary(Date.parse(answeredAt)),
  };
  insertAnswer.run({
    card_id: card.id,
    exercise_id: data.exercise_id,
    context: data.context,
    workout_request_id: data.workout_request_id,
    choice: data.choice,
    is_correct: correct ? 1 : 0,
    box_before: before?.box ?? null,
    box_after: after.box,
    answered_at: answeredAt,
    request_id: data.request_id,
    response_json: JSON.stringify(response),
  });
  return { response, replay: false };
});

knowledgeRouter.post("/knowledge/cards/:id/answers", (req, res) => {
  const id = routeId(req.params.id);
  if (!id) return res.status(400).json({ errors: { id: "Die ID muss eine positive ganze Zahl sein." } });
  const { data, errors } = validateKnowledgeAnswer(req.body);
  if (Object.keys(errors).length) return res.status(400).json({ errors });
  const card = cardById.get(id);
  if (!card) return res.status(404).json({ errors: { id: "Die Karte wurde nicht gefunden." } });
  if (data.choice >= JSON.parse(card.options_json).length)
    return res.status(400).json({ errors: { choice: "Bitte eine der angezeigten Antworten wählen." } });
  if (data.exercise_id !== null && !exerciseMuscle.get(data.exercise_id))
    return res.status(400).json({ errors: { exercise_id: "Die gewählte Übung existiert nicht." } });
  try {
    const { response, replay } = recordAnswer(card, data, new Date().toISOString());
    res.status(replay ? 200 : 201).json(response);
  } catch (error) {
    if (error instanceof KnowledgeError) return res.status(error.status).json({ errors: error.errors });
    throw error;
  }
});
