/**
 * Pausenwissen: Lernkarten mit verteilter Wiederholung (Leitner-System).
 *
 * Jede Karte steht in einer Stufe von 1 bis 5. Richtig beantwortet steigt sie
 * eine Stufe und kommt erst nach einer längeren Pause wieder, falsch beantwortet
 * fällt sie auf Stufe 1 zurück und ist am nächsten Tag wieder fällig. Stufe 5
 * heißt „sicher“: viermal in Folge richtig, mit wachsendem Abstand.
 *
 * Wie progression.js ist dieses Modul rein: keine Datenbank, keine Uhr. Zeit und
 * Daten liefert der Aufrufer, damit Tests jeden Fall exakt nachstellen können.
 */
export const KNOWLEDGE_TOPICS = ["progression", "hypertrophy", "strength", "technique", "recovery"];
export const KNOWLEDGE_CONTEXTS = ["rest", "rest_fail", "library"];
export const SOURCE_TYPES = ["meta_analysis", "study", "position_stand", "textbook"];
export const MASTERED_BOX = 5;
/** Höchstens so viele Karten werden pro Training gewertet – mehr wäre Ablenkung. */
export const CARDS_PER_TRAINING = 5;
/** Tage bis zur nächsten Wiederholung je Stufe. */
export const INTERVAL_DAYS = Object.freeze({ 1: 1, 2: 2, 3: 4, 4: 8, 5: 16 });
const DAY_MS = 86400000;

/** Neue Stufe nach einer Antwort. Eine neue Karte (box null) zählt wie Stufe 1. */
export const nextBox = (box, correct) => (correct ? Math.min((box ?? 1) + 1, MASTERED_BOX) : 1);

/** Fälligkeit als ISO-Zeitpunkt: Antwortzeit plus Intervall der neuen Stufe. */
export const dueAt = (answeredAt, box) =>
  new Date(Date.parse(answeredAt) + INTERVAL_DAYS[box] * DAY_MS).toISOString();

/** Fortschritt nach einer Antwort; `progress` ist der bisherige Stand oder null. */
export function applyAnswer(progress, correct, answeredAt) {
  const box = nextBox(progress?.box ?? null, correct);
  return {
    box,
    correct_count: (progress?.correct_count ?? 0) + (correct ? 1 : 0),
    wrong_count: (progress?.wrong_count ?? 0) + (correct ? 0 : 1),
    last_correct: correct ? 1 : 0,
    last_answered_at: answeredAt,
    due_at: dueAt(answeredAt, box),
  };
}

const isDue = (progress, now) => !progress || Date.parse(progress.due_at) <= now;

/**
 * Wählt die passendste fällige Karte. Bevorzugt werden Karten zur gerade
 * trainierten Übung (+4) oder Muskelgruppe (+2), nach einem verfehlten Satz
 * Karten mit trigger „fail“ (+3) und bereits begonnene Wiederholungen (+1).
 * Gleichstand: niedrigere Stufe zuerst, dann die am längsten fällige, dann die ID.
 */
export function pickCard(cards, progressById, { exerciseId = null, muscleGroup = null, context = "rest", exclude = [], now }) {
  const excluded = new Set(exclude);
  const scored = cards
    .filter((card) => !excluded.has(card.id) && isDue(progressById.get(card.id), now))
    .map((card) => {
      const progress = progressById.get(card.id);
      let score = 0;
      if (exerciseId != null && card.exercise_id === exerciseId) score += 4;
      if (muscleGroup != null && card.muscle_group === muscleGroup) score += 2;
      if (context === "rest_fail" && card.trigger === "fail") score += 3;
      if (progress) score += 1;
      return { card, score, box: progress?.box ?? 0, due: progress ? Date.parse(progress.due_at) : 0 };
    });
  scored.sort((a, b) => b.score - a.score || a.box - b.box || a.due - b.due || a.card.id - b.card.id);
  return scored[0]?.card ?? null;
}

/** Wissensstand für Startseite und Statistik. `answers` = Antworten der letzten 30 Tage. */
export function summarizeKnowledge(cards, progressById, answers, now) {
  const count = (list) => {
    let mastered = 0;
    let learning = 0;
    let fresh = 0;
    for (const card of list) {
      const progress = progressById.get(card.id);
      if (!progress) fresh += 1;
      else if (progress.box >= MASTERED_BOX) mastered += 1;
      else learning += 1;
    }
    return { total: list.length, mastered, learning, new: fresh };
  };
  return {
    ...count(cards),
    due: cards.filter((card) => isDue(progressById.get(card.id), now)).length,
    accuracy_30d: { answered: answers.length, correct: answers.filter((answer) => answer.is_correct).length },
    topics: KNOWLEDGE_TOPICS.map((topic) => ({ topic, ...count(cards.filter((card) => card.topic === topic)) })),
  };
}
