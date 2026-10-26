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
  "Gewicht muss in 0.25-kg-Schritten angegeben werden";
export const DOUBLE_RANGE_MESSAGE =
  "Bei Double Progression muss die maximale Wiederholungszahl größer als das Minimum sein (z.B. 8 bis 12).";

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

const object = (value) =>
  value !== null && typeof value === "object" && !Array.isArray(value);
export const namePattern = /^[\p{L}\p{N}][\p{L}\p{N}\s'’().,&+\-/·–—]*$/u;
export const positiveId = (value) =>
  typeof value === "number" && Number.isSafeInteger(value) && value > 0;
export const routeId = (value) =>
  /^\d+$/.test(value || "") &&
  Number.isSafeInteger(Number(value)) &&
  Number(value) > 0
    ? Number(value)
    : null;

function number(errors, field, value, min, max, integer = false) {
  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    value < min ||
    value > max ||
    (integer && !Number.isInteger(value))
  ) {
    errors[field] =
      `${integer ? "Eine ganze Zahl" : "Eine Zahl"} zwischen ${min} und ${max} ist erforderlich.`;
    return false;
  }
  return true;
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

export function validateExercise(input) {
  const errors = {};
  if (!object(input))
    return { errors: { body: "Ein JSON-Objekt ist erforderlich." } };
  name(errors, "name", input.name);
  enumValue(errors, "muscle_group", input.muscle_group, MUSCLE_GROUPS);
  enumValue(errors, "equipment", input.equipment, EQUIPMENT);
  const bar_weight =
    input.bar_weight ?? (input.equipment === "barbell" ? 20 : 0);
  number(errors, "bar_weight", bar_weight, 0, 50);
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
      description:
        typeof description === "string"
          ? description.replace(/<[^>]*>/g, "").trim()
          : "",
    },
  };
}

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
    Math.abs(data.current_weight * 4 - Math.round(data.current_weight * 4)) >
      1e-8
  )
    errors.current_weight = WEIGHT_STEP_MESSAGE;
  number(errors, "weight_increment", data.weight_increment, 0.5, 25);
  if (
    !errors.weight_increment &&
    Math.abs(
      data.weight_increment * 4 - Math.round(data.weight_increment * 4),
    ) > 1e-8
  )
    errors.weight_increment =
      "Die Steigerung muss in Schritten von 0,25 kg angegeben werden.";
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
  // Failure streak is internal state; a form cannot reset or forge it.
  data.failure_streak = existing?.failure_streak ?? 0;
  return { errors, data };
}

/** New routines need a program; full updates (PUT) keep the existing one. */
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
        Math.abs(set.weight * 4 - Math.round(set.weight * 4)) > 1e-8
      )
        errors[`${prefix}weight`] =
          "Das Gewicht muss durch 0,25 kg teilbar sein.";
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
