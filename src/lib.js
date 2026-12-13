/**
 * @fileoverview Gemeinsame Beschriftungen, Formatierungen und JSON-Anfragen
 * der Oberfläche.
 */

/**
 * Erhält Viertelkilogramm durch bis zu zwei Nachkommastellen.
 * @param {(number|string)} n Zahlenwert.
 * @param {number=} digits Höchstzahl der Nachkommastellen.
 * @return {string} Deutsch formatierte Zahl.
 */
export const number = (n, digits = 2) =>
  new Intl.NumberFormat("de-DE", { maximumFractionDigits: digits }).format(
    Number(n) || 0,
  );

/**
 * Formatiert ein Datum in der lokalen Zeitzone mit Tag und kurzem Monatsnamen.
 * @param {(string|number|!Date)} value Datum oder Zeitstempel.
 * @param {!Object=} opts Abweichende Optionen für Intl.DateTimeFormat.
 * @return {string} Deutsche Datumsangabe.
 */
export const date = (value, opts = {}) =>
  new Date(value).toLocaleDateString("de-DE", {
    day: "numeric",
    month: "short",
    ...opts,
  });

/**
 * Zeigt die verstrichene Zeit ohne angebrochene Sekunden an.
 * @param {number} sec Dauer in Sekunden.
 * @return {string} Minuten und zweistellige Sekunden.
 */
export const time = (sec) =>
  `${Math.floor(Math.max(0, sec) / 60)}:${String(Math.floor(Math.max(0, sec) % 60)).padStart(2, "0")}`;
export const muscleNames = {
  Chest: "Brust",
  Back: "Rücken",
  Legs: "Beine",
  Shoulders: "Schultern",
  Arms: "Arme",
  Core: "Bauch",
};
// Themen und Quellenarten im Wissensbereich.
export const knowledgeTopicNames = {
  progression: "Progression",
  hypertrophy: "Muskelaufbau",
  strength: "Kraft",
  technique: "Technik",
  recovery: "Regeneration",
};
export const sourceTypeNames = {
  meta_analysis: "Metaanalyse",
  study: "Studie",
  position_stand: "Positionspapier",
  textbook: "Fachbuch",
};
export const equipmentNames = {
  barbell: "Langhantel",
  dumbbell: "Kurzhantel",
  machine: "Maschine",
  cable: "Kabelzug",
  bodyweight: "Körpergewicht",
};
export const progressionNames = {
  linear: "Linear",
  double: "Double Progression",
  amrap: "AMRAP",
  none: "Konstant",
};

const plain = (value) => new Intl.NumberFormat("de-DE", { maximumFractionDigits: 2 }).format(Number(value) || 0);

/**
 * Formuliert die Regel mit den konkreten Zielwerten der Übung.
 * @param {!Object} config Aktuelle Trainingsvorgaben.
 * @return {string} Erklärung für die Planvorschau.
 */
export function progressionRule(config) {
  const sets = plain(config.target_sets);
  const min = plain(config.target_reps_min);
  const max = plain(config.target_reps_max);
  const increment = plain(config.weight_increment);
  switch (config.progression_type) {
    case "linear":
      return `Linear: +${increment} kg nach ${sets} × ${min}`;
    case "double":
      return `Double Progression: ${min}–${max} Wdh., dann +${increment} kg`;
    case "amrap":
      return `AMRAP: ${min}+ Wdh. im letzten Satz`;
    default:
      return "Konstant: Gewicht bleibt";
  }
}

/**
 * Summiert Gewicht mal Wiederholungen über alle Sätze außer Aufwärmsätzen.
 * @param {!Array<!Object>=} sets Protokollierte Sätze.
 * @return {number} Bewegtes Gesamtgewicht in kg.
 */
export const workoutVolume = (sets = []) =>
  sets
    .filter((s) => s.set_type !== "warmup")
    .reduce((sum, s) => sum + s.weight * s.completed_reps, 0);

/**
 * Wendet die Epley-Formel ohne Rundung an. Der Aufrufer filtert Fehlversuche
 * vor der Berechnung aus.
 * @param {{weight: number, completed_reps: number}} set Erfolgreich bewegtes
 *     Gewicht und Wiederholungen.
 * @return {number} Geschätztes Maximalgewicht in kg.
 */
export const epley = (set) => set.weight * (1 + set.completed_reps / 30);

/**
 * Bildet einen Datumsschlüssel aus den lokalen Kalenderfeldern.
 * @param {(string|number|!Date)} d Datum oder Zeitstempel.
 * @return {string} Lokaler Tag im Format YYYY-MM-DD.
 */
export const localDay = (d) => {
  const v = new Date(d);
  return `${v.getFullYear()}-${String(v.getMonth() + 1).padStart(2, "0")}-${String(v.getDate()).padStart(2, "0")}`;
};
export const defaults = {
  target_sets: 3,
  target_reps_min: 8,
  target_reps_max: 12,
  current_weight: 20,
  rest_success_sec: 90,
  rest_fail_sec: 180,
  progression_type: "double",
  weight_increment: 2.5,
  deload_threshold: 2,
  deload_percent: 10,
};

/**
 * Sendet JSON an die lokale API. Bei einem HTTP-Fehler enthält der abgelehnte
 * Promise einen Fehler mit Status, Feldmeldungen und Antwortdaten.
 * @param {string} path Pfad mit führendem Schrägstrich relativ zu /api.
 * @param {!Object=} options Fetch-Optionen mit optionalem, noch nicht
 *     kodiertem body.
 * @return {!Promise<*>} Dekodierte Antwort oder ein leeres Objekt bei
 *     fehlendem JSON.
 */
export async function api(path, options = {}) {
  const res = await fetch(`/api${path}`, {
    ...options,
    headers: { "Content-Type": "application/json", ...options.headers },
    ...(options.body ? { body: JSON.stringify(options.body) } : {}),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const error = new Error(
      data.message ||
        Object.values(data.errors || {})[0] ||
        "Die Anfrage konnte nicht verarbeitet werden.",
    );
    error.errors = data.errors || { general: error.message };
    error.status = res.status;
    error.data = data;
    throw error;
  }
  return data;
}
