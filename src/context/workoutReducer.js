/**
 * @fileoverview Verarbeitet Aktionen einer Trainingssitzung. Zeit und IDs
 * stammen aus den Aktionen, damit derselbe Ausgangszustand und dieselbe Aktion
 * reproduzierbare Ergebnisse liefern.
 */

import { sharesProgression } from "../../server/progression.js";

export const WORKOUT_STORAGE_KEY = "gainmaster.workout.v2";
// Gleiches Format unter dem Namen vor der Umbenennung: Ein laufendes Training geht nicht verloren.
export const PREVIOUS_WORKOUT_STORAGE_KEY = "liftin.workout.v2";
export const LEGACY_WORKOUT_STORAGE_KEY = "liftin.activeWorkout";
export const MAX_SESSION_AGE_MS = 7 * 86400000;

export const emptyRestTimer = {
  isRunning: false,
  remainingSec: 0,
  totalSec: 0,
  mode: "success",
  endsAt: null,
};

export const initialState = {
  programs: [],
  routines: [],
  exercises: [],
  history: [],
  activeSession: null,
  restTimer: { ...emptyRestTimer },
  lastWorkoutSummary: null,
};

const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const isId = (value) => (typeof value === "number" || typeof value === "string") && Number.isSafeInteger(Number(value)) && Number(value) > 0;
const validNumber = (value, min, max, integer = false) =>
  (typeof value === "number" || typeof value === "string") && value !== "" && Number.isFinite(Number(value)) &&
  Number(value) >= min && Number(value) <= max && (!integer || Number.isInteger(Number(value)));
const numeric = (value, fallback, min, max, integer = false) =>
  validNumber(value, min, max, integer) ? Number(value) : fallback;
const setTypes = new Set(["working", "warmup", "amrap", "dropset"]);
const totalSetCount = (session) => session.exercises.reduce((total, exercise) => total + exercise.sets.length, 0);
function completedStatus(reps, target) {
  if (reps === null) return "pending";
  return reps >= target ? "success" : "fail";
}

/**
 * Setzt beim ersten Tippen die Zielzahl und zieht danach je eine Wiederholung
 * ab. Nach null wird der Satz wieder geöffnet. Training und Demo verwenden
 * dieselbe Reihenfolge.
 * @param {!Object} set Satz mit Ziel, Ergebnis und Status.
 * @return {!Object} Kopie des Satzes mit aktualisiertem Ergebnis und Status.
 */
export function cycleSet(set) {
  const targetReps = numeric(set.targetReps, 5, 1, 100, true);
  if (set.status === "pending" || set.completedReps === null || set.completedReps === undefined)
    return { ...set, targetReps, completedReps: targetReps, status: "success" };
  const completedReps = Number(set.completedReps) > 0 ? Number(set.completedReps) - 1 : null;
  return { ...set, targetReps, completedReps, status: completedStatus(completedReps, targetReps) };
}

function newSet(exercise, id, values = {}) {
  const targetReps = numeric(values.targetReps ?? values.target_reps, numeric(exercise.target_reps_min, 5, 1, 100, true), 1, 100, true);
  const rawReps = values.completedReps ?? values.completed_reps;
  const pending = values.status === "pending" || values.done === false;
  const completedReps = !pending && validNumber(rawReps, 0, 100, true) ? Number(rawReps) : null;
  const rawWeight = numeric(values.weight, numeric(exercise.current_weight, 0, 0, 500), 0, 500);
  const setType = values.setType ?? values.set_type;
  return {
    id,
    weight: Math.round(rawWeight * 4) / 4,
    targetReps,
    completedReps,
    setType: setTypes.has(setType) ? setType : "working",
    rpe: validNumber(values.rpe, 1, 10) ? Number(values.rpe) : null,
    status: completedStatus(completedReps, targetReps),
  };
}

// Statt nur einer Restzeit wird der absolute Endzeitpunkt gespeichert. Daraus
// lässt sich die Restzeit nach Neuladen, Tab-Wechsel oder gedrosseltem
// setInterval jederzeit exakt neu berechnen.
function startTimer(seconds, mode, now, exerciseId = null) {
  const totalSec = Math.max(0, Math.min(3600, Math.round(Number(seconds) || 0)));
  const timer = { isRunning: totalSec > 0, remainingSec: totalSec, totalSec, mode: mode === "fail" ? "fail" : "success", endsAt: totalSec > 0 ? now + totalSec * 1000 : null };
  return exerciseId == null ? timer : { ...timer, exerciseId };
}

/**
 * Bestimmt die Restzeit aus dem absoluten Endzeitpunkt. Aufrunden verhindert,
 * dass die Anzeige vor Ablauf der Pause auf null springt.
 * @param {?Object} timer Gespeicherter Pausenzustand.
 * @param {number} now Aktueller Zeitpunkt in Millisekunden seit 1970.
 * @return {!Object} Aktualisierter Timer mit Restzeit in Sekunden.
 */
export function timerAt(timer, now) {
  if (!timer?.isRunning || !Number.isFinite(timer.endsAt)) return { ...emptyRestTimer, mode: timer?.mode === "fail" ? "fail" : "success" };
  const remainingSec = Math.max(0, Math.ceil((timer.endsAt - now) / 1000));
  return { ...timer, remainingSec, isRunning: remainingSec > 0, endsAt: remainingSec > 0 ? timer.endsAt : null };
}

function updateExercise(state, exerciseIndex, transform) {
  if (!state.activeSession || !Number.isInteger(exerciseIndex) || !state.activeSession.exercises[exerciseIndex]) return state;
  const previous = state.activeSession.exercises[exerciseIndex];
  const next = transform(previous);
  if (next === previous) return state;
  return { ...state, activeSession: { ...state.activeSession, exercises: state.activeSession.exercises.map((exercise, index) => index === exerciseIndex ? next : exercise) } };
}

function uniqueSetId(exercise, prefix) {
  let suffix = exercise.sets.length + 1;
  while (exercise.sets.some((set) => set.id === `${prefix}-${suffix}`)) suffix += 1;
  return `${prefix}-${suffix}`;
}

function loadBootstrap(state, payload) {
  const data = payload.data ?? payload;
  const history = Array.isArray(data.history) ? data.history : state.history;
  const programs = Array.isArray(data.programs) ? data.programs : state.programs;
  return {
    ...state,
    programs,
    routines: Array.isArray(data.routines) ? data.routines : programs.flatMap((program) => program.routines || []),
    exercises: Array.isArray(data.exercises) ? data.exercises : state.exercises,
    history: Array.isArray(data.workouts) ? data.workouts : history,
  };
}

function startWorkout(state, payload, action, now) {
  if (state.activeSession) return state;
  const routineId = typeof payload === "object" ? payload.routineId : payload;
  const routine = state.routines.find((item) => Number(item.id) === Number(routineId));
  if (!routine?.exercises?.length) return state;
  const id = payload.requestId || action.requestId || `session-${routine.id}-${now}`;
  return {
    ...state,
    activeSession: {
      id,
      request_id: id,
      routineId: routine.id,
      routineName: routine.name,
      programId: routine.program_id,
      startedAt: new Date(now).toISOString(),
      notes: "",
      exercises: routine.exercises.map((exercise) => ({
        ...exercise,
        sets: Array.from({ length: numeric(exercise.target_sets, 3, 1, 15, true) }, (_, index) => newSet(exercise, `${id}-${exercise.exercise_id}-${index + 1}`, {
          setType: exercise.progression_type === "amrap" && index === exercise.target_sets - 1 ? "amrap" : "working",
        })),
      })),
    },
    restTimer: { ...emptyRestTimer },
    lastWorkoutSummary: null,
  };
}

// Korrekturen und das direkte Loggen verwenden dieselbe Eingabeprüfung.
// Eine leere Eingabe öffnet den Satz wieder. Null Wiederholungen zählen als Versuch.
function applyDetails(exercise, set, details) {
  const next = { ...set };
  const { weight, completedReps, rpe, setType } = details;
  if (validNumber(weight, 0, 500) && Number.isInteger(Number(weight) * 4)) {
    next.weight = Number(weight);
  }
  if (completedReps === null || completedReps === "") next.completedReps = null;
  else if (validNumber(completedReps, 0, 100, true)) next.completedReps = Number(completedReps);
  if (rpe === null || rpe === "") next.rpe = null;
  else if (validNumber(rpe, 1, 10)) next.rpe = Number(rpe);

  if (setTypes.has(setType)) {
    const workCount = exercise.sets.filter((item) => item.setType !== "warmup").length;
    if (setType !== "warmup" || set.setType === "warmup" || workCount > exercise.target_sets) {
      next.setType = setType;
    }
  }
  next.status = completedStatus(next.completedReps, next.targetReps);
  return next;
}

function recordSet(state, payload, now, type) {
  const { exerciseIndex, setIndex } = payload;
  if (!Number.isInteger(exerciseIndex) || !Number.isInteger(setIndex)) return state;
  const exercise = state.activeSession?.exercises[exerciseIndex];
  const set = exercise?.sets[setIndex];
  if (!set) return state;

  let updated;
  if (type === "CYCLE_SET_STATUS") {
    updated = cycleSet(set);
  } else if (type === "LOG_SET") {
    const { weight, completedReps } = payload;
    if (!validNumber(completedReps, 0, 100, true)) return state;
    updated = applyDetails(exercise, set, { weight, completedReps });
  } else {
    updated = applyDetails(exercise, set, payload.details ?? payload.updates ?? payload);
  }
  const sets = [...exercise.sets];
  sets[setIndex] = updated;
  const next = updateExercise(state, exerciseIndex, () => ({ ...exercise, sets }));
  // Nachträgliche Korrekturen ändern die laufende Pause nicht.
  if (type === "UPDATE_SET_DETAILS") return next;
  if (updated.status === "pending") return { ...next, restTimer: { ...emptyRestTimer } };
  const seconds = updated.status === "success" ? exercise.rest_success_sec : exercise.rest_fail_sec;
  return { ...next, restTimer: startTimer(seconds, updated.status, now, exercise.exercise_id) };
}

function insertWarmups(state, payload, now) {
  const additions = payload.warmupSetsArray ?? payload.warmupSets ?? payload.sets;
  if (!Array.isArray(additions) || !state.activeSession) return state;
  const capacity = 400 - totalSetCount(state.activeSession);
  return updateExercise(state, payload.exerciseIndex, (exercise) => {
    const incoming = additions.filter(isObject).slice(0, Math.min(capacity, 100 - exercise.sets.length));
    if (!incoming.length) return exercise;
    const sets = [...exercise.sets];
    const warmups = incoming.map((set) => {
      const warmup = newSet(exercise, uniqueSetId({ sets }, `${state.activeSession.id}-warmup-${exercise.exercise_id}-${now}`), { ...set, setType: "warmup", status: "pending" });
      sets.push(warmup);
      return warmup;
    });
    return { ...exercise, sets: [...warmups, ...exercise.sets] };
  });
}

function addSet(state, payload, now) {
  if (!state.activeSession || totalSetCount(state.activeSession) >= 400) return state;
  return updateExercise(state, payload.exerciseIndex, (exercise) => {
    if (exercise.sets.length >= 100) return exercise;
    const last = exercise.sets.findLast((set) => set.setType !== "warmup");
    const set = newSet(exercise, uniqueSetId(exercise, `${state.activeSession.id}-${exercise.exercise_id}-${now}`), { weight: last?.weight, targetReps: last?.targetReps });
    // Ein AMRAP-Satz bleibt der letzte: Nur dann gilt der AMRAP-Bonus (server/progression.js).
    const trailingAmrap = exercise.sets.at(-1)?.setType === "amrap";
    const sets = trailingAmrap ? [...exercise.sets.slice(0, -1), set, exercise.sets.at(-1)] : [...exercise.sets, set];
    return { ...exercise, sets };
  });
}

function adjustTimer(state, payload, now) {
  if (!state.activeSession || !validNumber(payload.deltaSec, -3600, 3600)) return state;
  const current = state.restTimer.isRunning ? timerAt(state.restTimer, now).remainingSec : 0;
  const next = startTimer(current + Number(payload.deltaSec), state.restTimer.mode, now, state.restTimer.exerciseId);
  next.totalSec = Math.max(next.remainingSec, state.restTimer.totalSec + Number(payload.deltaSec), 0);
  return { ...state, restTimer: next };
}

function completeWorkout(state, payload, action) {
  const response = payload.responsePayload ?? payload;
  const workout = response.workout ?? response;
  if (!isId(workout.id)) return state;
  const alreadySaved = state.history.some((item) => Number(item.id) === Number(workout.id));
  const routineId = workout.routine_id ?? state.activeSession?.routineId;
  // Eine wiederholte Antwort (gleiche request_id) kann nach einem neueren
  // Bootstrap oder Workout eintreffen. Ihre alte Progression darf die aktuelle,
  // vom Server festgelegte Vorgabe nie überschreiben.
  const changes = !alreadySaved && Array.isArray(response.progressionChanges) ? response.progressionChanges : [];
  const updateRoutine = progressionUpdater(state.routines, routineId, changes);
  const programs = state.programs.map((program) => ({
    ...program,
    next_routine_index: !alreadySaved && program.is_active && program.routines?.some((routine) => Number(routine.id) === Number(routineId))
      ? (program.next_routine_index + 1) % program.routines.length : program.next_routine_index,
    routines: (program.routines || []).map(updateRoutine),
  }));
  const completedRequestId = workout.request_id ?? action.requestId;
  const matchesCurrent = Boolean(completedRequestId) && state.activeSession?.request_id === completedRequestId;
  return {
    ...state,
    programs,
    routines: state.routines.map(updateRoutine),
    history: [workout, ...state.history.filter((item) => Number(item.id) !== Number(workout.id))],
    activeSession: matchesCurrent ? null : state.activeSession,
    restTimer: matchesCurrent ? { ...emptyRestTimer } : state.restTimer,
    lastWorkoutSummary: response,
  };
}

// Erfasst auch die passende lineare Vorgabe der nächsten Routine.
function progressionUpdater(routines, routineId, changes) {
  const completedRoutine = routines.find((routine) => Number(routine.id) === Number(routineId));
  const programId = completedRoutine?.program_id;
  // Wie im Server: Geteilte lineare Übungen steigen im ganzen Programm gemeinsam.
  const linked = (routine, exercise) => Number(routine.id) === Number(routineId) ||
    (programId != null && routine.program_id === programId &&
      completedRoutine.exercises.some((source) => sharesProgression(source, exercise)));
  return (routine) => ({
    ...routine,
    exercises: routine.exercises.map((exercise) => {
      const change = linked(routine, exercise) && changes.find((item) => item.exercise_id === exercise.exercise_id);
      return change ? { ...exercise, current_weight: change.newWeight, failure_streak: change.failureStreak } : exercise;
    }),
  });
}

/**
 * Wendet eine Aktion an, ohne den bisherigen Zustand zu verändern. Bei
 * unverändertem Inhalt bleibt auch die Objektreferenz erhalten.
 * @param {!Object} state Bisheriger Trainingszustand.
 * @param {!Object} action Aktion mit Typ und gegebenenfalls Nutzdaten und
 *     Zeitstempel.
 * @return {!Object} Zustand nach der Aktion.
 */
export function workoutReducer(state, action) {
  const payload = action.payload ?? {};
  const now = Number.isFinite(action.now) ? action.now : Date.now();
  switch (action.type) {
    case "LOAD_BOOTSTRAP_DATA":
      return loadBootstrap(state, payload);
    case "START_WORKOUT":
      return startWorkout(state, payload, action, now);
    case "CYCLE_SET_STATUS":
    case "UPDATE_SET_DETAILS":
    case "LOG_SET":
      return recordSet(state, payload, now, action.type);
    case "INJECT_WARMUP_SETS":
      return insertWarmups(state, payload, now);
    case "ADD_SET":
      return addSet(state, payload, now);
    case "REMOVE_SET":
      return updateExercise(state, payload.exerciseIndex, (exercise) => {
        const set = exercise.sets[payload.setIndex];
        if (!set || (set.setType !== "warmup" && exercise.sets.filter((item) => item.setType !== "warmup").length <= exercise.target_sets)) return exercise;
        return { ...exercise, sets: exercise.sets.filter((_, index) => index !== payload.setIndex) };
      });
    case "START_REST_TIMER":
      return state.activeSession ? { ...state, restTimer: startTimer(payload.seconds, payload.mode, now) } : state;
    // Jede Sekunde vom setInterval im Provider ausgelöst. Neuer Zustand nur, wenn
    // sich die angezeigte Sekunde wirklich ändert – sonst unnötige Renders.
    case "TICK_REST_TIMER": {
      if (!state.restTimer.isRunning) return state;
      const restTimer = timerAt(state.restTimer, now);
      return restTimer.remainingSec === state.restTimer.remainingSec ? state : { ...state, restTimer };
    }
    case "ADJUST_REST_TIMER":
      return adjustTimer(state, payload, now);
    case "STOP_REST_TIMER":
      return { ...state, restTimer: { ...emptyRestTimer } };
    case "UPDATE_SESSION_NOTES":
      return state.activeSession ? { ...state, activeSession: { ...state.activeSession, notes: String(payload.notes ?? "").slice(0, 2000) } } : state;
    case "COMPLETE_WORKOUT_SUCCESS":
      return completeWorkout(state, payload, action);
    case "CANCEL_WORKOUT":
      return { ...state, activeSession: null, restTimer: { ...emptyRestTimer } };
    case "DISMISS_WORKOUT_SUMMARY":
      return { ...state, lastWorkoutSummary: null };
    default:
      return state;
  }
}

function migrateSession(legacy) {
  if (!isObject(legacy?.routine) || !Array.isArray(legacy.sets)) return null;
  return {
    id: legacy.request_id,
    request_id: legacy.request_id,
    routineId: legacy.routine.id,
    routineName: legacy.routine.name,
    programId: legacy.routine.program_id,
    startedAt: legacy.started_at,
    notes: legacy.notes,
    exercises: Array.isArray(legacy.routine.exercises) ? legacy.routine.exercises.map((exercise) => ({ ...exercise, sets: legacy.sets.filter((set) => set?.exercise_id === exercise.exercise_id) })) : [],
  };
}

function restoreTimer(rawTimer, now) {
  const restTimer = timerAt({
    ...emptyRestTimer,
    ...(isObject(rawTimer) ? rawTimer : {}),
    isRunning: rawTimer?.isRunning === true,
    endsAt: Number.isFinite(rawTimer?.endsAt) && rawTimer.endsAt <= now + 3600000 ? rawTimer.endsAt : null,
    totalSec: numeric(rawTimer?.totalSec, 0, 0, 3600, true),
    mode: rawTimer?.mode === "fail" ? "fail" : "success",
    ...(isId(rawTimer?.exerciseId) ? { exerciseId: Number(rawTimer.exerciseId) } : {}),
  }, now);
  restTimer.totalSec = Math.max(restTimer.remainingSec, restTimer.totalSec);
  return restTimer;
}

/**
 * Prüft die Daten aus dem Browserspeicher und übernimmt bei Bedarf das ältere,
 * flache Satzformat. Abgelaufene oder unbrauchbare Sitzungen werden verworfen.
 * @param {*} saved Gelesener Stand im aktuellen Format.
 * @param {*=} legacy Optionaler Stand vor der Formatumstellung.
 * @param {number=} now Vergleichszeit in Millisekunden seit 1970.
 * @return {!Object} Anfangszustand mit der gegebenenfalls wiederhergestellten
 *     Sitzung und der verbleibenden Pause.
 */
export function hydrateWorkoutState(saved, legacy = null, now = Date.now()) {
  const base = { ...initialState, restTimer: { ...emptyRestTimer } };
  const source = isObject(saved?.activeSession) ? saved.activeSession : null;
  const session = source ?? migrateSession(legacy);
  if (!session || !isId(session.routineId)) return base;
  if (typeof session.startedAt !== "string" || !Number.isFinite(Date.parse(session.startedAt))) return base;
  if (!Array.isArray(session.exercises) || !session.exercises.length || session.exercises.length > 20) return base;
  // Der Server nimmt nur Trainings der letzten sieben Tage an (validators.js). Ein
  // älterer Stand ließe sich nie mehr speichern und würde die App blockieren.
  if (Date.parse(session.startedAt) < now - MAX_SESSION_AGE_MS) return base;
  const requestId = typeof session.request_id === "string" && /^[a-zA-Z0-9_-]{8,100}$/.test(session.request_id)
    ? session.request_id : `session-${session.routineId}-${Date.parse(session.startedAt)}`;
  let count = 0;
  const exercises = session.exercises.filter((exercise) => isObject(exercise) && isId(exercise.exercise_id) && Array.isArray(exercise.sets)).map((exercise) => {
    const sets = exercise.sets.filter(isObject).slice(0, Math.max(0, Math.min(100, 400 - count))).map((set, index) => newSet(exercise, typeof set.id === "string" ? set.id : `${requestId}-${exercise.exercise_id}-${index + 1}`, set));
    count += sets.length;
    return {
      ...exercise,
      exercise_id: Number(exercise.exercise_id),
      name: typeof exercise.name === "string" ? exercise.name : "Übung",
      target_sets: numeric(exercise.target_sets, Math.max(1, sets.filter((set) => set.setType !== "warmup").length), 1, 15, true),
      target_reps_min: numeric(exercise.target_reps_min, 5, 1, 100, true),
      target_reps_max: numeric(exercise.target_reps_max, 5, 1, 100, true),
      current_weight: numeric(exercise.current_weight, 0, 0, 500),
      rest_success_sec: numeric(exercise.rest_success_sec, 90, 0, 1800, true),
      rest_fail_sec: numeric(exercise.rest_fail_sec, 180, 0, 1800, true),
      sets,
    };
  });
  if (exercises.length !== session.exercises.length || exercises.some((exercise) => !exercise.sets.length) || new Set(exercises.map((exercise) => exercise.exercise_id)).size !== exercises.length || !count) return base;
  const rawTimer = source ? saved.restTimer : {
    isRunning: Number.isFinite(legacy.restUntil), endsAt: legacy.restUntil, totalSec: 0, mode: "success",
  };
  const restTimer = restoreTimer(rawTimer, now);
  return {
    ...base,
    activeSession: { id: requestId, request_id: requestId, routineId: Number(session.routineId), routineName: typeof session.routineName === "string" ? session.routineName : "Training", programId: session.programId, startedAt: new Date(session.startedAt).toISOString(), notes: typeof session.notes === "string" ? session.notes.slice(0, 2000) : "", exercises },
    restTimer,
  };
}

/**
 * Bereitet den Trainingsabschluss für die API vor. Offene Sätze entfallen,
 * erfasste Fehlversuche mit null Wiederholungen bleiben erhalten. Die
 * ursprüngliche Satznummer bleibt auch bei Lücken bestehen.
 * @param {?Object} session Laufende Sitzung mit Übungen und Sätzen.
 * @return {!Object} Anfragedaten mit gleichbleibender Anfrage-ID für
 *     Wiederholungen.
 * @throws {Error} Wenn die Sitzung fehlt oder noch Arbeitssätze ausstehen.
 */
export function serializeWorkoutSession(session) {
  if (!session) throw new Error("Es läuft gerade kein Training.");
  for (const exercise of session.exercises) {
    const completed = exercise.sets.filter((set) => set.setType !== "warmup" && set.status !== "pending");
    if (completed.length < exercise.target_sets)
      throw new Error(`${exercise.name}: Schließe alle ${exercise.target_sets} Arbeitssätze ab. Auch 0 Wiederholungen zählen als erfasster Satz.`);
  }
  return {
    routine_id: Number(session.routineId),
    started_at: session.startedAt,
    notes: session.notes,
    request_id: session.request_id,
    sets: session.exercises.flatMap((exercise) => exercise.sets.map((set, index) => ({ set, index })).filter(({ set }) => set.status !== "pending").map(({ set, index }) => ({
      exercise_id: Number(exercise.exercise_id),
      set_number: index + 1,
      set_type: set.setType,
      weight: set.weight,
      target_reps: set.targetReps,
      completed_reps: set.completedReps,
      rpe: set.rpe,
    }))),
  };
}
