/**
 * @fileoverview Berechnet die Wiederholungen im Leitner-System. Richtige
 * Antworten verlängern den Abstand bis zur nächsten Frage. Nach einem Fehler
 * ist die Karte am Folgetag wieder fällig. Zeitpunkte und Lernstände liefert
 * der Aufrufer.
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

/**
 * Erhöht bei richtiger Antwort die Lernstufe bis zur Höchststufe. Ein Fehler
 * setzt die Karte auf Stufe 1 zurück.
 * @param {?number} box Bisherige Stufe oder null bei der ersten Antwort.
 * @param {boolean} correct Ob die Antwort richtig war.
 * @return {number} Neue Stufe von 1 bis 5.
 */
export const nextBox = (box, correct) => (correct ? Math.min((box ?? 1) + 1, MASTERED_BOX) : 1);

/**
 * Berechnet den nächsten Termin anhand der bereits aktualisierten Stufe.
 * @param {string} answeredAt Antwortzeit als ISO-Zeitstempel.
 * @param {number} box Lernstufe nach der Antwort.
 * @return {string} Nächste Fälligkeit als ISO-Zeitstempel in UTC.
 */
export const dueAt = (answeredAt, box) =>
  new Date(Date.parse(answeredAt) + INTERVAL_DAYS[box] * DAY_MS).toISOString();

/**
 * Erstellt den Folgestand einer Karte, ohne den bisherigen zu verändern.
 * @param {?Object} progress Bisheriger Lernstand oder null für eine neue
 *     Karte.
 * @param {boolean} correct Ob die Antwort richtig war.
 * @param {string} answeredAt Antwortzeit als ISO-Zeitstempel.
 * @return {!Object} Lernstufe, Antwortzähler, Ergebnis und nächste Fälligkeit.
 */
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
 * Gewichtet fällige Karten nach Übung, Muskelgruppe, Fehlversuch und
 * bisherigem Lernstand. Bei Gleichstand entscheiden niedrigere Stufe, frühere
 * Fälligkeit und zuletzt die Karten-ID.
 * @param {!Array<!Object>} cards Verfügbare Karten.
 * @param {!Map<number, !Object>} progressById Lernstand nach Karten-ID.
 * @param {!Object} options Vergleichszeit now in Millisekunden seit 1970 sowie
 *     optionale Filter für Übung, Kontext und ausgeschlossene Karten.
 * @return {?Object} Passendste Karte oder null, falls keine Karte infrage
 *     kommt.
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

/**
 * Zählt Karten pro Lernstufe und Thema und wertet die übergebenen Antworten
 * aus. Der Aufrufer grenzt den Zeitraum der Antworten ein.
 * @param {!Array<!Object>} cards Gesamter Kartenbestand.
 * @param {!Map<number, !Object>} progressById Lernstand nach Karten-ID.
 * @param {!Array<!Object>} answers Antworten der letzten 30 Tage.
 * @param {number} now Vergleichszeit in Millisekunden seit 1970.
 * @return {!Object} Lernstand, fällige Karten und Anzahl richtiger Antworten.
 */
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
