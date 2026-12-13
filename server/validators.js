/**
 * @fileoverview Prüft API-Eingaben vor dem Schreiben in die Datenbank.
 * Verschachtelte Feldpfade ordnen Fehler der jeweiligen Übung oder dem
 * jeweiligen Satz zu.
 */

/** Zulässige Muskelgruppen entsprechend dem Datenbankschema. */
export const MUSCLE_GROUPS = [
  "Chest",
  "Back",
  "Legs",
  "Shoulders",
  "Arms",
  "Core",
];
export const EQUIPMENT = [
  "barbell",
  "dumbbell",
  "machine",
  "cable",
  "bodyweight",
];
export const PROGRESSION_TYPES = ["linear", "double", "amrap", "none"];
export const SET_TYPES = ["warmup", "working", "amrap", "dropset"];

export const WEIGHT_STEP_MESSAGE =
  "Das Gewicht muss in Schritten von 0,25 kg angegeben werden.";
export const INCREMENT_STEP_MESSAGE =
  "Die Steigerung muss in Schritten von 0,25 kg angegeben werden.";
export const DOUBLE_RANGE_MESSAGE =
  "Bei Double Progression muss die maximale Wiederholungszahl größer als das Minimum sein (z.B. 8 bis 12).";

/**
 * Vorgaben für neue Übungen. Die Schlüssel bestimmen auch die beim Anlegen
 * einer Routine gespeicherten Konfigurationsfelder.
 */
export const ROUTINE_DEFAULTS = {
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
  failure_streak: 0,
};

/**
 * Entfernt einfache HTML-Tags aus Freitext. Ein weiteres öffnendes Zeichen
 * beendet die Suche im aktuellen Tag und begrenzt den Aufwand bei langen
 * Eingaben. Beim Anzeigen muss der Text weiterhin maskiert werden.
 * @param {*} value Zu bereinigender Inhalt.
 * @return {string} Text ohne die erkannten Tags.
 */
export const stripTags = (value) =>
  String(value).replace(/<\/?[a-z][^<>]*>/gi, "");

const object = (value) =>
  value !== null && typeof value === "object" && !Array.isArray(value);
export const namePattern = /^[\p{L}\p{N}][\p{L}\p{N}\s'’().,&+\-/·–—]*$/u;

/**
 * Prüft eine numerische ID aus einem JSON-Objekt ohne Typumwandlung.
 * @param {*} value Übermittelter Feldwert.
 * @return {boolean} Ob der Wert eine positive, sicher darstellbare Ganzzahl
 *     ist.
 */
export const positiveId = (value) =>
  typeof value === "number" && Number.isSafeInteger(value) && value > 0;

/**
 * Liest eine dezimale ID aus dem URL-Pfad oder der Abfrage.
 * @param {string} value Ungeprüfte Ziffernfolge.
 * @return {?number} Positive, sicher darstellbare ID oder null.
 */
export const routeId = (value) =>
  /^\d+$/.test(value || "") &&
  Number.isSafeInteger(Number(value)) &&
  Number(value) > 0
    ? Number(value)
    : null;

// Feldname → Bezeichnung und Einheit für konkrete Fehlermeldungen. Verschachtelte
// Felder (sets.3.weight, exercises.0.target_sets) nutzen den letzten Teil.
const FIELD_LABELS = {
  target_sets: ["Die Satzanzahl"],
  target_reps_min: ["Die minimale Wiederholungszahl"],
  target_reps_max: ["Die maximale Wiederholungszahl"],
  current_weight: ["Das Arbeitsgewicht", "kg"],
  weight_increment: ["Die Steigerung", "kg"],
  rest_success_sec: ["Die Pause nach einem geschafften Satz", "Sekunden"],
  rest_fail_sec: ["Die Pause nach einem Fehlversuch", "Sekunden"],
  deload_threshold: ["Die Zahl der Fehlversuche bis zum Deload"],
  deload_percent: ["Der Deload", "%"],
  bar_weight: ["Das Hantelgewicht", "kg"],
  set_number: ["Die Satznummer"],
  weight: ["Das Gewicht", "kg"],
  target_reps: ["Die Zielwiederholungszahl"],
  completed_reps: ["Die geschaffte Wiederholungszahl"],
  rpe: ["Der RPE-Wert"],
};
const formatBound = (value) =>
  new Intl.NumberFormat("de-DE", { maximumFractionDigits: 2 }).format(value);
const isQuarterStep = (value) =>
  Math.abs(value * 4 - Math.round(value * 4)) <= 1e-8;

function number(errors, field, value, min, max, integer = false) {
  const [label, unit] = FIELD_LABELS[field.split(".").at(-1)] ?? ["Der Wert"];
  const suffix = unit ? ` ${unit}` : "";
  if (typeof value !== "number" || !Number.isFinite(value))
    errors[field] = `${label} muss eine Zahl sein.`;
  else if (integer && !Number.isInteger(value))
    errors[field] = `${label} muss eine ganze Zahl sein.`;
  else if (value < min || value > max)
    errors[field] =
      `${label} muss zwischen ${formatBound(min)} und ${formatBound(max)}${suffix} liegen.`;
  else return true;
  return false;
}
function name(errors, field, value, min = 3, max = 60) {
  if (
    typeof value !== "string" ||
    value.trim().length < min ||
    value.trim().length > max
  )
    errors[field] = `Der Name muss ${min} bis ${max} Zeichen lang sein.`;
  else if (!namePattern.test(value.trim()))
    errors[field] =
      "Bitte nur Buchstaben, Zahlen, Leerzeichen und einfache Satzzeichen verwenden.";
}
function enumValue(errors, field, value, options) {
  if (!options.includes(value))
    errors[field] = `Erlaubte Werte: ${options.join(", ")}.`;
}

/**
 * Prüft die Stammdaten einer Übung. Für Langhanteln gilt ohne explizite Angabe
 * ein Stangengewicht von 20 kg.
 * @param {*} input Ungeprüfter JSON-Inhalt.
 * @return {{errors: !Object, data: (!Object|undefined)}} Feldfehler und
 *     aufbereitete Werte. Nur bei leerem Fehlerobjekt dürfen die Daten
 *     übernommen werden.
 */
export function validateExercise(input) {
  const errors = {};
  if (!object(input))
    return { errors: { body: "Ein JSON-Objekt ist erforderlich." } };
  name(errors, "name", input.name);
  enumValue(errors, "muscle_group", input.muscle_group, MUSCLE_GROUPS);
  enumValue(errors, "equipment", input.equipment, EQUIPMENT);
  const bar_weight =
    input.bar_weight ?? (input.equipment === "barbell" ? 20 : 0);
  if (number(errors, "bar_weight", bar_weight, 0, 50) && !isQuarterStep(bar_weight))
    errors.bar_weight = "Das Hantelgewicht muss in Schritten von 0,25 kg angegeben werden.";
  if (input.equipment !== "barbell" && bar_weight !== 0)
    errors.bar_weight =
      "Nur Langhantelübungen dürfen ein Hantelgewicht besitzen.";
  const description = input.description ?? "";
  if (typeof description !== "string" || description.length > 600)
    errors.description =
      "Die Beschreibung darf höchstens 600 Zeichen enthalten.";
  return {
    errors,
    data: {
      name: typeof input.name === "string" ? input.name.trim() : "",
      muscle_group: input.muscle_group,
      equipment: input.equipment,
      bar_weight,
      // Erst Typ und Länge prüfen, dann bereinigen – nie Regex auf unbegrenzte Eingaben.
      description:
        typeof description === "string" && description.length <= 600
          ? stripTags(description).trim()
          : "",
    },
  };
}

/**
 * Ergänzt fehlende Felder aus der gespeicherten Vorgabe und danach aus den
 * Standardwerten. Prüft auch die Grenzen der gewählten Progression.
 * @param {*} input Ungeprüfter JSON-Inhalt.
 * @param {?Object=} existing Bisherige Vorgabe bei einer Teiländerung.
 * @return {{errors: !Object, data: (!Object|undefined)}} Feldfehler und
 *     aufbereitete Werte. Nur bei leerem Fehlerobjekt dürfen die Daten
 *     übernommen werden.
 */
export function validateRoutineExercise(input, existing = null) {
  const errors = {};
  if (!object(input))
    return {
      errors: { body: "Die Übungseinstellungen müssen ein JSON-Objekt sein." },
    };
  const source = { ...ROUTINE_DEFAULTS, ...(existing || {}), ...input };
  const data = {};
  for (const key of Object.keys(ROUTINE_DEFAULTS)) data[key] = source[key];
  if ("exercise_id" in source) {
    data.exercise_id = source.exercise_id;
    if (!positiveId(data.exercise_id))
      errors.exercise_id = "Bitte eine gültige Übung auswählen.";
  }
  number(errors, "target_sets", data.target_sets, 1, 15, true);
  number(errors, "target_reps_min", data.target_reps_min, 1, 100, true);
  number(errors, "target_reps_max", data.target_reps_max, 1, 100, true);
  if (!errors.target_reps_min && !errors.target_reps_max) {
    if (
      data.progression_type === "double" &&
      data.target_reps_min >= data.target_reps_max
    )
      errors.target_reps_max = DOUBLE_RANGE_MESSAGE;
    else if (data.target_reps_min > data.target_reps_max)
      errors.target_reps_max =
        "Das Maximum muss mindestens dem Minimum entsprechen.";
  }
  if (
    number(errors, "current_weight", data.current_weight, 0, 500) &&
    !isQuarterStep(data.current_weight)
  )
    errors.current_weight = WEIGHT_STEP_MESSAGE;
  if (
    number(errors, "weight_increment", data.weight_increment, 0.5, 25) &&
    !isQuarterStep(data.weight_increment)
  )
    errors.weight_increment = INCREMENT_STEP_MESSAGE;
  number(errors, "rest_success_sec", data.rest_success_sec, 10, 600, true);
  number(errors, "rest_fail_sec", data.rest_fail_sec, 0, 1800, true);
  number(errors, "deload_threshold", data.deload_threshold, 1, 20, true);
  number(errors, "deload_percent", data.deload_percent, 1, 90);
  enumValue(
    errors,
    "progression_type",
    data.progression_type,
    PROGRESSION_TYPES,
  );
  // Nur der Trainingsabschluss darf den Fehlversuchszähler ändern.
  data.failure_streak = existing?.failure_streak ?? 0;
  return { errors, data };
}

/**
 * Prüft die Routine und ordnet Fehler dem Index der jeweiligen Übung zu. Beim
 * Anlegen ist die Programm-ID erforderlich.
 * @param {*} input Ungeprüfter JSON-Inhalt.
 * @param {{requireProgram: (boolean|undefined)}=} options Beim Ersetzen bleibt
 *     die Programmzuordnung erhalten.
 * @return {{errors: !Object, data: (!Object|undefined)}} Feldfehler und
 *     aufbereitete Werte. Nur bei leerem Fehlerobjekt dürfen die Daten
 *     übernommen werden.
 */
export function validateRoutine(input, { requireProgram = true } = {}) {
  const errors = {};
  if (!object(input))
    return { errors: { body: "Ein JSON-Objekt ist erforderlich." } };
  name(errors, "name", input.name, 3, 60);
  if (requireProgram && !positiveId(input.program_id))
    errors.program_id = "Bitte ein gültiges Programm auswählen.";
  const exercises = [];
  if (
    !Array.isArray(input.exercises) ||
    input.exercises.length < 1 ||
    input.exercises.length > 20
  )
    errors.exercises = "Eine Routine benötigt 1 bis 20 Übungen.";
  else {
    const seen = new Set();
    input.exercises.forEach((exercise, index) => {
      const result = validateRoutineExercise(exercise);
      if (!positiveId(exercise?.exercise_id))
        result.errors.exercise_id = "Bitte eine gültige Übung auswählen.";
      if (seen.has(exercise?.exercise_id))
        result.errors.exercise_id =
          "Eine Übung darf nur einmal in der Routine vorkommen.";
      seen.add(exercise?.exercise_id);
      for (const [key, value] of Object.entries(result.errors))
        errors[`exercises.${index}.${key}`] = value;
      exercises.push(result.data);
    });
  }
  return {
    errors,
    data: {
      name: typeof input.name === "string" ? input.name.trim() : "",
      program_id: input.program_id,
      exercises,
    },
  };
}

/**
 * Prüft Zeitfenster und Sätze eines Trainings. Satznummern müssen pro Übung
 * eindeutig sein. Den Abgleich mit der Routine übernimmt die Transaktion.
 * @param {*} input Ungeprüfter JSON-Inhalt.
 * @return {{errors: !Object, data: (!Object|undefined)}} Feldfehler und
 *     aufbereitete Werte. Nur bei leerem Fehlerobjekt dürfen die Daten
 *     übernommen werden.
 */
export function validateWorkout(input) {
  const errors = {};
  if (!object(input))
    return { errors: { body: "Ein JSON-Objekt ist erforderlich." } };
  if (!positiveId(input.routine_id))
    errors.routine_id = "Bitte eine gültige Routine auswählen.";
  const started =
    typeof input.started_at === "string" ? Date.parse(input.started_at) : NaN;
  if (
    !Number.isFinite(started) ||
    started > Date.now() + 60000 ||
    started < Date.now() - 7 * 86400000
  )
    errors.started_at =
      "Der Trainingsbeginn muss innerhalb der letzten sieben Tage liegen.";
  const notes = input.notes ?? "";
  if (typeof notes !== "string" || notes.length > 2000)
    errors.notes = "Notizen dürfen höchstens 2000 Zeichen enthalten.";
  const request_id = input.request_id ?? null;
  if (
    request_id !== null &&
    (typeof request_id !== "string" ||
      !/^[a-zA-Z0-9_-]{8,100}$/.test(request_id))
  )
    errors.request_id =
      "Die Anfrage-ID muss 8 bis 100 Buchstaben, Ziffern, Bindestriche oder Unterstriche enthalten.";
  const sets = [];
  if (
    !Array.isArray(input.sets) ||
    input.sets.length < 1 ||
    input.sets.length > 400
  )
    errors.sets = "Bitte 1 bis 400 vollständig erfasste Sätze übermitteln.";
  else {
    const seen = new Set();
    input.sets.forEach((set, index) => {
      const prefix = `sets.${index}.`;
      if (!object(set)) {
        errors[`sets.${index}`] = "Ein Satz muss ein JSON-Objekt sein.";
        return;
      }
      if (!positiveId(set.exercise_id))
        errors[`${prefix}exercise_id`] = "Bitte eine gültige Übung auswählen.";
      number(errors, `${prefix}set_number`, set.set_number, 1, 100, true);
      enumValue(errors, `${prefix}set_type`, set.set_type, SET_TYPES);
      if (
        number(errors, `${prefix}weight`, set.weight, 0, 500) &&
        !isQuarterStep(set.weight)
      )
        errors[`${prefix}weight`] = WEIGHT_STEP_MESSAGE;
      number(errors, `${prefix}target_reps`, set.target_reps, 1, 100, true);
      number(
        errors,
        `${prefix}completed_reps`,
        set.completed_reps,
        0,
        100,
        true,
      );
      if (set.rpe != null) number(errors, `${prefix}rpe`, set.rpe, 1, 10);
      const key = `${set.exercise_id}:${set.set_number}`;
      if (seen.has(key))
        errors[`${prefix}set_number`] =
          "Satznummern müssen pro Übung eindeutig sein.";
      seen.add(key);
      sets.push({
        exercise_id: set.exercise_id,
        set_number: set.set_number,
        set_type: set.set_type,
        weight: set.weight,
        target_reps: set.target_reps,
        completed_reps: set.completed_reps,
        rpe: set.rpe ?? null,
      });
    });
  }
  return {
    errors,
    data: {
      routine_id: input.routine_id,
      started_at: Number.isFinite(started)
        ? new Date(started).toISOString()
        : "",
      notes,
      request_id,
      sets,
    },
  };
}

// Die Quiz-API unterscheidet Bibliothek und Trainingspausen.
const KNOWLEDGE_CONTEXT_VALUES = ["rest", "rest_fail", "library"];
const REQUEST_ID_PATTERN = /^[a-zA-Z0-9_-]{8,100}$/;
const REQUEST_ID_MESSAGE =
  "Die Anfrage-ID muss 8 bis 100 Buchstaben, Ziffern, Bindestriche oder Unterstriche enthalten.";

/**
 * Liest Filter für die nächste Quizkarte und zerlegt die Liste der
 * auszuschließenden Karten-IDs.
 * @param {!Object} query Abfrageparameter aus Express.
 * @return {{errors: !Object, data: !Object}} Feldfehler und normalisierte
 *     Filter.
 */
export function validateKnowledgeQuery(query) {
  const errors = {};
  const context = query.context ?? "rest";
  enumValue(errors, "context", context, KNOWLEDGE_CONTEXT_VALUES);
  let exercise_id = null;
  if (query.exercise_id !== undefined && query.exercise_id !== "") {
    exercise_id = routeId(query.exercise_id);
    if (!exercise_id) errors.exercise_id = "Die Übungs-ID muss eine positive ganze Zahl sein.";
  }
  let exclude = [];
  if (query.exclude !== undefined && query.exclude !== "") {
    if (typeof query.exclude !== "string" || !/^\d{1,9}(,\d{1,9}){0,49}$/.test(query.exclude))
      errors.exclude = "Höchstens 50 Karten-IDs, durch Kommas getrennt.";
    else exclude = query.exclude.split(",").map(Number);
  }
  const workout_request_id = query.workout_request_id ?? null;
  if (workout_request_id !== null && (typeof workout_request_id !== "string" || !REQUEST_ID_PATTERN.test(workout_request_id)))
    errors.workout_request_id = REQUEST_ID_MESSAGE;
  if (context !== "library" && workout_request_id === null && !errors.context)
    errors.workout_request_id = "Pausenkarten gehören zu einem laufenden Training.";
  return { errors, data: { context, exercise_id, exclude, workout_request_id } };
}

/**
 * Prüft die Form einer Quizantwort. Die Route prüft anschließend, ob die
 * gewählte Option für diese Karte existiert.
 * @param {*} input Ungeprüfter JSON-Inhalt.
 * @return {{errors: !Object, data: (!Object|undefined)}} Feldfehler und
 *     aufbereitete Werte. Nur bei leerem Fehlerobjekt dürfen die Daten
 *     übernommen werden.
 */
export function validateKnowledgeAnswer(input) {
  const errors = {};
  if (!object(input)) return { errors: { body: "Ein JSON-Objekt ist erforderlich." } };
  if (typeof input.choice !== "number" || !Number.isInteger(input.choice) || input.choice < 0 || input.choice > 3)
    errors.choice = "Bitte eine der angezeigten Antworten wählen.";
  enumValue(errors, "context", input.context, KNOWLEDGE_CONTEXT_VALUES);
  const exercise_id = input.exercise_id ?? null;
  if (exercise_id !== null && !positiveId(exercise_id))
    errors.exercise_id = "Bitte eine gültige Übung angeben.";
  if (typeof input.request_id !== "string" || !REQUEST_ID_PATTERN.test(input.request_id))
    errors.request_id = REQUEST_ID_MESSAGE;
  const workout_request_id = input.workout_request_id ?? null;
  if (workout_request_id !== null && (typeof workout_request_id !== "string" || !REQUEST_ID_PATTERN.test(workout_request_id)))
    errors.workout_request_id = REQUEST_ID_MESSAGE;
  else if (input.context !== "library" && workout_request_id === null && !errors.context)
    errors.workout_request_id = "Pausenkarten gehören zu einem laufenden Training.";
  return {
    errors,
    data: { choice: input.choice, context: input.context, exercise_id, request_id: input.request_id, workout_request_id },
  };
}
