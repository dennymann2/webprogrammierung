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
  // Pausenwissen: Wissensstand vom Server und die gerade gezeigte Karte.
  knowledge: null,
  knowledgeCard: null,
};
const emptySessionKnowledge = () => ({ shown: [], answers: [], hidden: false });

const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const isId = (value) => (typeof value === "number" || typeof value === "string") && Number.isSafeInteger(Number(value)) && Number(value) > 0;
const validNumber = (value, min, max, integer = false) =>
  (typeof value === "number" || typeof value === "string") && value !== "" && Number.isFinite(Number(value)) &&
  Number(value) >= min && Number(value) <= max && (!integer || Number.isInteger(Number(value)));
const numeric = (value, fallback, min, max, integer = false) =>
  validNumber(value, min, max, integer) ? Number(value) : fallback;
const setTypes = ["working", "warmup", "amrap", "dropset"];
const totalSetCount = (session) => session.exercises.reduce((total, exercise) => total + exercise.sets.length, 0);
const completedStatus = (reps, target) => reps === null ? "pending" : reps >= target ? "success" : "fail";

/**
 * Tipp auf eine Satzzelle: offen → Ziel erreicht → eine Wiederholung weniger
 * … → 0 → wieder offen. Wird vom echten Tracker und vom Beispiel auf der
 * Startseite gemeinsam genutzt, damit sich beide identisch verhalten.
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
  const completedReps = values.status === "pending" || values.done === false
    ? null : validNumber(rawReps, 0, 100, true) ? Number(rawReps) : null;
  const rawWeight = numeric(values.weight, numeric(exercise.current_weight, 0, 0, 500), 0, 500);
  const setType = values.setType ?? values.set_type;
  return {
    id,
    weight: Math.round(rawWeight * 4) / 4,
    targetReps,
    completedReps,
    setType: setTypes.includes(setType) ? setType : "working",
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
  // Die Übung, deren Satz die Pause ausgelöst hat: Danach wählt Pausenwissen die Karte.
  return exerciseId == null ? timer : { ...timer, exerciseId };
}

/** Timerzustand zum Zeitpunkt `now`; aufgerundet, damit „0:00“ erst beim echten Ende erscheint. */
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

/**
 * Reducer für useReducer: (alter Zustand, Aktion) → neuer Zustand.
 *
 * Er ist bewusst rein: kein Date.now(), keine Zufalls-IDs, kein localStorage.
 * Zeit und IDs liefert der Provider in der Aktion mit (siehe WorkoutContext),
 * damit Tests jede Aktionsfolge exakt nachspielen können. Jeder Fall gibt ein
 * neues Objekt zurück und verändert den alten Zustand nie (Immutabilität) –
 * nur so erkennt React per Referenzvergleich, dass neu gerendert werden muss.
 * Ändert eine Aktion nichts, wird derselbe `state` zurückgegeben; React
 * überspringt dann das Rendern.
 */
export function workoutReducer(state, action) {
  const payload = action.payload ?? {};
  const now = Number.isFinite(action.now) ? action.now : Date.now();
  switch (action.type) {
    case "LOAD_BOOTSTRAP_DATA": {
      const data = payload.data ?? payload;
      const programs = Array.isArray(data.programs) ? data.programs : state.programs;
      return {
        ...state,
        programs,
        routines: Array.isArray(data.routines) ? data.routines : programs.flatMap((program) => program.routines || []),
        exercises: Array.isArray(data.exercises) ? data.exercises : state.exercises,
        history: Array.isArray(data.workouts) ? data.workouts : Array.isArray(data.history) ? data.history : state.history,
        knowledge: isObject(data.knowledge) ? data.knowledge : state.knowledge,
      };
    }
    case "START_WORKOUT": {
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
          knowledge: emptySessionKnowledge(),
          exercises: routine.exercises.map((exercise) => ({
            ...exercise,
            sets: Array.from({ length: numeric(exercise.target_sets, 3, 1, 15, true) }, (_, index) => newSet(exercise, `${id}-${exercise.exercise_id}-${index + 1}`, {
              setType: exercise.progression_type === "amrap" && index === exercise.target_sets - 1 ? "amrap" : "working",
            })),
          })),
        },
        restTimer: { ...emptyRestTimer },
        lastWorkoutSummary: null,
        knowledgeCard: null,
      };
    }
    case "CYCLE_SET_STATUS": {
      const exercise = state.activeSession?.exercises[payload.exerciseIndex];
      const set = exercise?.sets[payload.setIndex];
      if (!set) return state;
      const nextSet = cycleSet(set);
      const next = updateExercise(state, payload.exerciseIndex, (current) => ({ ...current, sets: current.sets.map((item, index) => index === payload.setIndex ? nextSet : item) }));
      return { ...next, restTimer: nextSet.status === "pending" ? { ...emptyRestTimer } : startTimer(nextSet.status === "success" ? exercise.rest_success_sec : exercise.rest_fail_sec, nextSet.status, now, exercise.exercise_id) };
    }
    case "UPDATE_SET_DETAILS": {
      const details = payload.details ?? payload.updates ?? payload;
      return updateExercise(state, payload.exerciseIndex, (exercise) => {
        const set = exercise.sets[payload.setIndex];
        if (!set) return exercise;
        const next = { ...set };
        if ("weight" in details && validNumber(details.weight, 0, 500) && Number.isInteger(Number(details.weight) * 4)) next.weight = Number(details.weight);
        if ("completedReps" in details) {
          if (details.completedReps === null || details.completedReps === "") next.completedReps = null;
          else if (validNumber(details.completedReps, 0, 100, true)) next.completedReps = Number(details.completedReps);
        }
        if ("rpe" in details) {
          if (details.rpe === null || details.rpe === "") next.rpe = null;
          else if (validNumber(details.rpe, 1, 10)) next.rpe = Number(details.rpe);
        }
        if (setTypes.includes(details.setType)) {
          const workCount = exercise.sets.filter((item) => item.setType !== "warmup").length;
          if (details.setType !== "warmup" || set.setType === "warmup" || workCount > exercise.target_sets) next.setType = details.setType;
        }
        next.status = completedStatus(next.completedReps, next.targetReps);
        return { ...exercise, sets: exercise.sets.map((item, index) => index === payload.setIndex ? next : item) };
      });
    }
    case "LOG_SET": {
      // Konsole „Satz loggen“: Gewicht und tatsächliche Wiederholungen in einem Schritt
      // übernehmen und – wie beim Tipp auf den Satz – die passende Pause starten.
      const exercise = state.activeSession?.exercises[payload.exerciseIndex];
      if (!exercise?.sets[payload.setIndex] || !validNumber(payload.completedReps, 0, 100, true)) return state;
      const next = workoutReducer(state, { type: "UPDATE_SET_DETAILS", payload: { exerciseIndex: payload.exerciseIndex, setIndex: payload.setIndex, details: { weight: payload.weight, completedReps: payload.completedReps } }, now });
      const logged = next.activeSession.exercises[payload.exerciseIndex].sets[payload.setIndex];
      return { ...next, restTimer: startTimer(logged.status === "success" ? exercise.rest_success_sec : exercise.rest_fail_sec, logged.status, now, exercise.exercise_id) };
    }
    case "INJECT_WARMUP_SETS": {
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
    case "ADD_SET": {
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
    case "ADJUST_REST_TIMER": {
      if (!state.activeSession || !validNumber(payload.deltaSec, -3600, 3600)) return state;
      const current = state.restTimer.isRunning ? timerAt(state.restTimer, now).remainingSec : 0;
      const next = startTimer(current + Number(payload.deltaSec), state.restTimer.mode, now, state.restTimer.exerciseId);
      next.totalSec = Math.max(next.remainingSec, state.restTimer.totalSec + Number(payload.deltaSec), 0);
      return { ...state, restTimer: next };
    }
    case "STOP_REST_TIMER":
      return { ...state, restTimer: { ...emptyRestTimer } };
    case "UPDATE_SESSION_NOTES":
      return state.activeSession ? { ...state, activeSession: { ...state.activeSession, notes: String(payload.notes ?? "").slice(0, 2000) } } : state;
    case "COMPLETE_WORKOUT_SUCCESS": {
      const response = payload.responsePayload ?? payload;
      const workout = response.workout ?? response;
      if (!isId(workout.id)) return state;
      const alreadySaved = state.history.some((item) => Number(item.id) === Number(workout.id));
      const routineId = workout.routine_id ?? state.activeSession?.routineId;
      // Eine wiederholte Antwort (gleiche request_id) kann nach einem neueren
      // Bootstrap oder Workout eintreffen. Ihre alte Progression darf die aktuelle,
      // vom Server festgelegte Vorgabe nie überschreiben.
      const changes = !alreadySaved && Array.isArray(response.progressionChanges) ? response.progressionChanges : [];
      const completedRoutine = state.routines.find((routine) => Number(routine.id) === Number(routineId));
      const programId = completedRoutine?.program_id;
      // Wie im Server: Geteilte lineare Übungen steigen im ganzen Programm gemeinsam.
      const linked = (routine, exercise) => Number(routine.id) === Number(routineId) ||
        (programId != null && routine.program_id === programId &&
          completedRoutine.exercises.some((source) => sharesProgression(source, exercise)));
      const updateRoutine = (routine) => ({
        ...routine,
        exercises: routine.exercises.map((exercise) => {
          const change = linked(routine, exercise) && changes.find((item) => item.exercise_id === exercise.exercise_id);
          return change ? { ...exercise, current_weight: change.newWeight, failure_streak: change.failureStreak } : exercise;
        }),
      });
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
        lastWorkoutSummary: matchesCurrent ? { ...response, knowledgeAnswers: state.activeSession.knowledge?.answers ?? [] } : response,
        knowledgeCard: matchesCurrent ? null : state.knowledgeCard,
      };
    }
    case "CANCEL_WORKOUT":
      return { ...state, activeSession: null, restTimer: { ...emptyRestTimer }, knowledgeCard: null };
    case "KNOWLEDGE_CARD_LOADED": {
      const card = payload.card;
      if (!state.activeSession || !isObject(card) || !isId(card.id)) return state;
      const knowledge = state.activeSession.knowledge ?? emptySessionKnowledge();
      return {
        ...state,
        knowledgeCard: { card, requestId: String(payload.requestId ?? `answer-${card.id}-${now}`), status: "open", choice: null, result: null, error: null },
        activeSession: { ...state.activeSession, knowledge: { ...knowledge, shown: [...knowledge.shown, card.id].slice(-50) } },
      };
    }
    case "KNOWLEDGE_ANSWER_SUBMITTED":
      return state.knowledgeCard?.status === "open" ? { ...state, knowledgeCard: { ...state.knowledgeCard, status: "grading", choice: payload.choice, error: null } } : state;
    case "KNOWLEDGE_ANSWER_RESULT": {
      const result = payload.result;
      if (!state.knowledgeCard || !isObject(result) || result.card_id !== state.knowledgeCard.card.id) return state;
      const knowledge = state.activeSession?.knowledge ?? emptySessionKnowledge();
      return {
        ...state,
        knowledge: isObject(result.summary) ? result.summary : state.knowledge,
        knowledgeCard: { ...state.knowledgeCard, status: "answered", result },
        activeSession: state.activeSession && { ...state.activeSession, knowledge: { ...knowledge, answers: [...knowledge.answers, { card_id: result.card_id, correct: result.correct === true }] } },
      };
    }
    case "KNOWLEDGE_ANSWER_FAILED":
      return state.knowledgeCard ? { ...state, knowledgeCard: { ...state.knowledgeCard, status: "open", error: String(payload.message ?? "Die Antwort konnte nicht gespeichert werden.") } } : state;
    case "KNOWLEDGE_HIDE_FOR_SESSION":
      return state.activeSession ? { ...state, knowledgeCard: null, activeSession: { ...state.activeSession, knowledge: { ...(state.activeSession.knowledge ?? emptySessionKnowledge()), hidden: true } } } : state;
    case "DISMISS_WORKOUT_SUMMARY":
      return { ...state, lastWorkoutSummary: null };
    default:
      return state;
  }
}

/** Liest den nicht vertrauenswürdigen Browserspeicher, inklusive des alten flachen Satzformats. */
export function hydrateWorkoutState(saved, legacy = null, now = Date.now()) {
  const base = { ...initialState, restTimer: { ...emptyRestTimer } };
  const source = isObject(saved?.activeSession) ? saved.activeSession : null;
  const old = !source && isObject(legacy?.routine) && Array.isArray(legacy.sets) ? legacy : null;
  const session = source ?? (old ? {
    id: old.request_id,
    request_id: old.request_id,
    routineId: old.routine.id,
    routineName: old.routine.name,
    programId: old.routine.program_id,
    startedAt: old.started_at,
    notes: old.notes,
    exercises: Array.isArray(old.routine.exercises) ? old.routine.exercises.map((exercise) => ({ ...exercise, sets: old.sets.filter((set) => set?.exercise_id === exercise.exercise_id) })) : [],
  } : null);
  if (!session || !isId(session.routineId) || typeof session.startedAt !== "string" || !Number.isFinite(Date.parse(session.startedAt)) || !Array.isArray(session.exercises) || !session.exercises.length || session.exercises.length > 20) return base;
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
  const rawTimer = old ? { isRunning: Number.isFinite(old.restUntil), endsAt: old.restUntil, totalSec: 0, mode: "success" } : saved.restTimer;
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
  return {
    ...base,
    activeSession: { id: requestId, request_id: requestId, routineId: Number(session.routineId), routineName: typeof session.routineName === "string" ? session.routineName : "Dein Training", programId: session.programId, startedAt: new Date(session.startedAt).toISOString(), notes: typeof session.notes === "string" ? session.notes.slice(0, 2000) : "", knowledge: hydrateSessionKnowledge(session.knowledge), exercises },
    restTimer,
  };
}

/** Gezeigte und beantwortete Karten eines laufenden Trainings – aus dem Speicher nur geprüft übernommen. */
function hydrateSessionKnowledge(value) {
  if (!isObject(value)) return emptySessionKnowledge();
  const ids = (list) => (Array.isArray(list) ? list.filter(isId).map(Number).slice(-50) : []);
  const answers = Array.isArray(value.answers)
    ? value.answers.filter((answer) => isObject(answer) && isId(answer.card_id)).slice(0, 50).map((answer) => ({ card_id: Number(answer.card_id), correct: answer.correct === true }))
    : [];
  return { shown: ids(value.shown), answers, hidden: value.hidden === true };
}

/** Die Progression berechnet allein der Server; er erwartet abgeschlossene Sätze in snake_case. */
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
