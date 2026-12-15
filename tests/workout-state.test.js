/**
 * @fileoverview Spielt Trainingsaktionen und das Wiederherstellen
 * gespeicherter Sitzungen nach. Der Integrationstest vergleicht den lokalen
 * Abschluss mit der API.
 */

import test from "node:test";
import assert from "node:assert/strict";
import { cycleSet, emptyRestTimer, hydrateWorkoutState, initialState, serializeWorkoutSession, workoutReducer } from "../src/context/workoutReducer.js";
import { validateWorkout } from "../server/validators.js";

const now = Date.now();
const exercise = { id: 11, exercise_id: 1, name: "Kniebeuge", target_sets: 2, target_reps_min: 5, target_reps_max: 5, current_weight: 80, rest_success_sec: 90, rest_fail_sec: 180, progression_type: "linear", failure_streak: 0 };
const routine = { id: 10, program_id: 1, name: "Workout A", exercises: [exercise] };
const secondRoutine = { ...routine, id: 20, name: "Workout B" };
const bootstrap = { programs: [{ id: 1, name: "StrongLifts", is_active: true, next_routine_index: 0, routines: [routine, secondRoutine] }], exercises: [{ id: 1, name: "Kniebeuge" }], workouts: [] };
const reduce = (state, type, payload, at = now) => workoutReducer(state, { type, payload, now: at });
const loaded = () => reduce(initialState, "LOAD_BOOTSTRAP_DATA", structuredClone(bootstrap));
const started = () => reduce(loaded(), "START_WORKOUT", { routineId: 10, requestId: "test-session-001" });

test("start copies the live prescription and refuses to replace an unfinished workout", () => {
  const state = started();
  assert.equal(state.activeSession.routineName, "Workout A");
  assert.equal(state.activeSession.exercises[0].sets.length, 2);
  assert.deepEqual(state.activeSession.exercises[0].sets.map(({ weight, targetReps, completedReps, status }) => ({ weight, targetReps, completedReps, status })), [
    { weight: 80, targetReps: 5, completedReps: null, status: "pending" },
    { weight: 80, targetReps: 5, completedReps: null, status: "pending" },
  ]);
  assert.equal(reduce(state, "START_WORKOUT", { routineId: 20 }), state);
  assert.equal(state.routines[0].exercises[0].sets, undefined);
});

test("one-tap logs all reps, then every decrement including zero, then reopens the set", () => {
  let set = { targetReps: 5, completedReps: null, status: "pending", weight: 80 };
  const actual = [];
  for (let index = 0; index < 7; index += 1) {
    set = cycleSet(set);
    actual.push([set.completedReps, set.status]);
  }
  assert.deepEqual(actual, [[5, "success"], [4, "fail"], [3, "fail"], [2, "fail"], [1, "fail"], [0, "fail"], [null, "pending"]]);
});

test("successful and failed taps use distinct rests; time follows the clock after suspension", () => {
  const pending = started();
  const success = reduce(pending, "CYCLE_SET_STATUS", { exerciseIndex: 0, setIndex: 0 });
  assert.deepEqual(success.restTimer, { isRunning: true, remainingSec: 90, totalSec: 90, mode: "success", endsAt: now + 90000, exerciseId: 1 });
  const failed = reduce(success, "CYCLE_SET_STATUS", { exerciseIndex: 0, setIndex: 0 }, now + 1000);
  assert.equal(failed.restTimer.mode, "fail");
  assert.equal(failed.restTimer.remainingSec, 180);
  const resumed = reduce(failed, "TICK_REST_TIMER", {}, now + 92000);
  assert.equal(resumed.restTimer.remainingSec, 89);
  const expired = reduce(resumed, "TICK_REST_TIMER", {}, now + 500000);
  assert.equal(expired.restTimer.remainingSec, 0);
  assert.equal(expired.restTimer.isRunning, false);
  assert.equal(pending.activeSession.exercises[0].sets[0].status, "pending");
});

test("logging a set stores weight and reps in one step and starts the matching rest", () => {
  const hit = reduce(started(), "LOG_SET", { exerciseIndex: 0, setIndex: 0, weight: 82.5, completedReps: 5 });
  assert.deepEqual((({ weight, completedReps, status }) => ({ weight, completedReps, status }))(hit.activeSession.exercises[0].sets[0]), { weight: 82.5, completedReps: 5, status: "success" });
  assert.equal(hit.restTimer.totalSec, 90);
  const miss = reduce(hit, "LOG_SET", { exerciseIndex: 0, setIndex: 1, weight: 82.5, completedReps: 3 });
  assert.equal(miss.activeSession.exercises[0].sets[1].status, "fail");
  assert.equal(miss.restTimer.mode, "fail");
  assert.equal(miss.restTimer.totalSec, 180);
  assert.equal(reduce(hit, "LOG_SET", { exerciseIndex: 0, setIndex: 1, weight: 82.5, completedReps: -1 }), hit);
  assert.equal(reduce(hit, "LOG_SET", { exerciseIndex: 0, setIndex: 9, weight: 82.5, completedReps: 5 }), hit);
});

test("timer adjustment uses actual remaining duration and clamps at zero", () => {
  let state = reduce(started(), "START_REST_TIMER", { seconds: 90, mode: "fail" });
  state = reduce(state, "ADJUST_REST_TIMER", { deltaSec: 30 }, now + 20000);
  assert.equal(state.restTimer.remainingSec, 100);
  assert.equal(state.restTimer.endsAt, now + 120000);
  assert.equal(state.restTimer.mode, "fail");
  state = reduce(state, "ADJUST_REST_TIMER", { deltaSec: -180 }, now + 21000);
  assert.equal(state.restTimer.remainingSec, 0);
  assert.equal(state.restTimer.isRunning, false);
});

test("bootstrap refresh updates plans without replacing the active session or running rest", () => {
  const state = reduce(started(), "CYCLE_SET_STATUS", { exerciseIndex: 0, setIndex: 0 });
  const changed = structuredClone(bootstrap);
  changed.programs[0].routines[0].exercises[0].current_weight = 82.5;
  const refreshed = reduce(state, "LOAD_BOOTSTRAP_DATA", changed);
  assert.equal(refreshed.routines[0].exercises[0].current_weight, 82.5);
  assert.equal(refreshed.activeSession, state.activeSession);
  assert.equal(refreshed.activeSession.exercises[0].sets[0].weight, 80);
  assert.equal(refreshed.restTimer, state.restTimer);
});

test("editing records explicit reps, preserves zero, validates details, and can reopen a set", () => {
  let state = reduce(started(), "UPDATE_SET_DETAILS", { exerciseIndex: 0, setIndex: 0, details: { weight: 82.5, completedReps: 0, rpe: 9.5 } });
  let set = state.activeSession.exercises[0].sets[0];
  assert.equal(set.completedReps, 0);
  assert.equal(set.status, "fail");
  assert.equal(set.rpe, 9.5);
  state = reduce(state, "UPDATE_SET_DETAILS", { exerciseIndex: 0, setIndex: 0, details: { weight: 800, completedReps: -2, rpe: 11, setType: "malformed" } });
  assert.deepEqual(state.activeSession.exercises[0].sets[0], set);
  state = reduce(state, "UPDATE_SET_DETAILS", { exerciseIndex: 0, setIndex: 0, details: { completedReps: 7 } });
  assert.equal(state.activeSession.exercises[0].sets[0].status, "success");
  state = reduce(state, "UPDATE_SET_DETAILS", { exerciseIndex: 0, setIndex: 0, details: { completedReps: "", rpe: "" } });
  set = state.activeSession.exercises[0].sets[0];
  assert.equal(set.status, "pending");
  assert.equal(set.completedReps, null);
  assert.equal(set.rpe, null);
});

test("warmup injection preserves logged work and required working sets cannot disappear", () => {
  let state = reduce(started(), "CYCLE_SET_STATUS", { exerciseIndex: 0, setIndex: 0 });
  const work = state.activeSession.exercises[0].sets;
  state = reduce(state, "INJECT_WARMUP_SETS", { exerciseIndex: 0, warmupSetsArray: [{ weight: 20, targetReps: 8 }, { weight: 40, target_reps: 5 }] });
  assert.deepEqual(state.activeSession.exercises[0].sets.slice(2), work);
  assert.equal(state.activeSession.exercises[0].sets[0].setType, "warmup");
  assert.equal(state.activeSession.exercises[0].sets[0].status, "pending");
  const beforeRemove = state;
  state = reduce(state, "REMOVE_SET", { exerciseIndex: 0, setIndex: 2 });
  assert.equal(state, beforeRemove);
  state = reduce(state, "UPDATE_SET_DETAILS", { exerciseIndex: 0, setIndex: 2, details: { setType: "warmup" } });
  assert.equal(state.activeSession.exercises[0].sets[2].setType, "working");
  state = reduce(state, "REMOVE_SET", { exerciseIndex: 0, setIndex: 0 });
  assert.equal(state.activeSession.exercises[0].sets.length, 3);
  state = reduce(state, "ADD_SET", { exerciseIndex: 0 });
  assert.equal(state.activeSession.exercises[0].sets.length, 4);
  state = reduce(state, "REMOVE_SET", { exerciseIndex: 0, setIndex: 3 });
  assert.equal(state.activeSession.exercises[0].sets.length, 3);
});

test("a persisted session restores every completed set and the correct clock remainder", () => {
  let state = reduce(started(), "CYCLE_SET_STATUS", { exerciseIndex: 0, setIndex: 0 });
  state = reduce(state, "UPDATE_SET_DETAILS", { exerciseIndex: 0, setIndex: 1, details: { completedReps: 0, weight: 77.5 } });
  state = reduce(state, "UPDATE_SESSION_NOTES", { notes: "Heute etwas müde." });
  const snapshot = JSON.parse(JSON.stringify({ version: 2, activeSession: state.activeSession, restTimer: state.restTimer }));
  const restored = hydrateWorkoutState(snapshot, null, now + 31000);
  assert.deepEqual(restored.activeSession, state.activeSession);
  assert.equal(restored.restTimer.remainingSec, 59);
  assert.equal(restored.restTimer.endsAt, now + 90000);
  assert.equal(hydrateWorkoutState(snapshot, null, now + 100000).restTimer.isRunning, false);
});

test("legacy migration retains failed zero-rep sets and pending sets", () => {
  const legacy = {
    routine,
    request_id: "legacy-session-123",
    started_at: new Date(now).toISOString(),
    notes: "Altbestand",
    restUntil: now + 30000,
    sets: [
      { exercise_id: 1, set_number: 1, set_type: "working", weight: 80, target_reps: 5, completed_reps: 0, done: true, rpe: 10 },
      { exercise_id: 1, set_number: 2, set_type: "working", weight: 80, target_reps: 5, completed_reps: 5, done: false, rpe: null },
    ],
  };
  const restored = hydrateWorkoutState(null, legacy, now);
  const sets = restored.activeSession.exercises[0].sets;
  assert.deepEqual(sets.map((set) => [set.completedReps, set.status]), [[0, "fail"], [null, "pending"]]);
  assert.equal(restored.activeSession.request_id, legacy.request_id);
  assert.equal(restored.restTimer.remainingSec, 30);
});

test("malformed storage cannot create an invalid session or corrupt completed values", () => {
  for (const value of [null, {}, [], { activeSession: {} }, { activeSession: { routineId: 1, startedAt: "bad", exercises: [] } }])
    assert.equal(hydrateWorkoutState(value).activeSession, null);
  const saved = structuredClone(started());
  saved.activeSession.exercises[0].sets[0].completedReps = "invalid";
  saved.activeSession.exercises[0].sets[0].status = "success";
  saved.restTimer = { isRunning: true, endsAt: "tomorrow", remainingSec: 90 };
  const restored = hydrateWorkoutState(saved, null, now);
  assert.equal(restored.activeSession.exercises[0].sets[0].status, "pending");
  assert.equal(restored.restTimer.isRunning, false);
});

test("restoration rejects duplicate exercises and normalizes unusable display values and timers", () => {
  const saved = structuredClone(started());
  saved.activeSession.exercises[0].name = { malformed: true };
  saved.activeSession.exercises[0].rest_success_sec = { malformed: true };
  saved.activeSession.exercises[0].sets[0].completedReps = false;
  saved.activeSession.exercises[0].sets[0].status = "success";
  saved.restTimer = { isRunning: true, endsAt: now + 86400000, totalSec: 90, mode: "fail" };
  const restored = hydrateWorkoutState(saved, null, now);
  assert.equal(restored.activeSession.exercises[0].name, "Übung");
  assert.equal(restored.activeSession.exercises[0].rest_success_sec, 90);
  assert.equal(restored.activeSession.exercises[0].sets[0].status, "pending");
  assert.equal(restored.restTimer.isRunning, false);
  saved.activeSession.exercises.push(structuredClone(saved.activeSession.exercises[0]));
  assert.equal(hydrateWorkoutState(saved, null, now).activeSession, null);
});

test("completion submits only completed sets with valid server types and rejects unfinished work", () => {
  let state = started();
  assert.throws(() => serializeWorkoutSession(state.activeSession), /alle 2 Arbeitssätze/);
  state = reduce(state, "INJECT_WARMUP_SETS", { exerciseIndex: 0, warmupSetsArray: [{ weight: 20, targetReps: 5 }] });
  state = reduce(state, "CYCLE_SET_STATUS", { exerciseIndex: 0, setIndex: 1 });
  state = reduce(state, "UPDATE_SET_DETAILS", { exerciseIndex: 0, setIndex: 2, details: { completedReps: 0 } });
  const body = serializeWorkoutSession(state.activeSession);
  assert.equal(body.sets.length, 2);
  assert.deepEqual(body.sets.map((set) => [set.set_number, set.completed_reps]), [[2, 5], [3, 0]]);
  assert.equal(body.request_id, "test-session-001");
  assert.deepEqual(validateWorkout(body).errors, {});
});

test("successful completion updates history, next routine, weights and summary without duplicate rotation", () => {
  const state = started();
  const response = {
    workout: { id: 50, routine_id: 10, routine_name: "Workout A", request_id: "test-session-001", total_volume: 800, sets: [] },
    progressionChanges: [{ exercise_id: 1, newWeight: 82.5, failureStreak: 0 }],
    newPRs: [],
  };
  const saved = reduce(state, "COMPLETE_WORKOUT_SUCCESS", response);
  assert.equal(saved.activeSession, null);
  assert.deepEqual(saved.restTimer, emptyRestTimer);
  assert.equal(saved.history[0], response.workout);
  // Die Zusammenfassung trägt zusätzlich die in diesem Training beantworteten Karten.
  assert.deepEqual(saved.lastWorkoutSummary, response);
  assert.equal(saved.programs[0].next_routine_index, 1);
  assert.equal(saved.programs[0].routines[0].exercises[0].current_weight, 82.5);
  assert.equal(saved.routines[0].exercises[0].current_weight, 82.5);
  // Für die gleiche lineare Kniebeuge gilt das neue Gewicht auch in Einheit B.
  assert.equal(saved.routines[1].exercises[0].current_weight, 82.5);
  assert.equal(saved.programs[0].routines[1].exercises[0].current_weight, 82.5);
  const replayed = reduce(saved, "COMPLETE_WORKOUT_SUCCESS", response);
  assert.equal(replayed.programs[0].next_routine_index, 1);
  assert.equal(replayed.history.length, 1);
  const newSession = reduce(saved, "START_WORKOUT", { routineId: 10 });
  assert.equal(newSession.activeSession.exercises[0].sets[0].weight, 82.5);
});

test("only linear lifts with the same scheme in the same program share progression", () => {
  const data = structuredClone(bootstrap);
  data.programs[0].routines[1].exercises[0] = { ...exercise, id: 21, progression_type: "double", target_reps_max: 8 };
  data.programs.push({ id: 2, name: "Anderer Plan", is_active: false, next_routine_index: 0, routines: [{ ...routine, id: 30, program_id: 2, exercises: [{ ...exercise, id: 31 }] }] });
  const state = reduce(reduce(initialState, "LOAD_BOOTSTRAP_DATA", data), "START_WORKOUT", { routineId: 10, requestId: "test-session-002" });
  const saved = reduce(state, "COMPLETE_WORKOUT_SUCCESS", {
    workout: { id: 60, routine_id: 10, request_id: "test-session-002", sets: [] },
    progressionChanges: [{ exercise_id: 1, newWeight: 82.5, failureStreak: 0 }],
  });
  assert.equal(saved.programs[0].routines[0].exercises[0].current_weight, 82.5);
  assert.equal(saved.programs[0].routines[1].exercises[0].current_weight, 80);
  assert.equal(saved.programs[1].routines[0].exercises[0].current_weight, 80);
});

test("a late completion response cannot clear a different session", () => {
  const state = started();
  const result = reduce(state, "COMPLETE_WORKOUT_SUCCESS", { workout: { id: 51, routine_id: 20, request_id: "different-request-001" } });
  assert.equal(result.activeSession, state.activeSession);
});

test("completion requires the submitted session identity before clearing local sets", () => {
  const state = started();
  const response = { workout: { id: 52, routine_id: 10, request_id: null } };
  const unidentified = reduce(state, "COMPLETE_WORKOUT_SUCCESS", response);
  assert.equal(unidentified.activeSession, state.activeSession);
  const identified = workoutReducer(state, { type: "COMPLETE_WORKOUT_SUCCESS", payload: response, requestId: "test-session-001", now });
  assert.equal(identified.activeSession, null);
});

test("an old completion replay cannot undo newer authoritative progression", () => {
  const data = structuredClone(bootstrap);
  data.programs[0].routines[0].exercises[0].current_weight = 85;
  data.workouts = [{ id: 50, routine_id: 10, request_id: "previous-session-001" }];
  const state = reduce(initialState, "LOAD_BOOTSTRAP_DATA", data);
  const replayed = reduce(state, "COMPLETE_WORKOUT_SUCCESS", {
    workout: data.workouts[0],
    progressionChanges: [{ exercise_id: 1, newWeight: 82.5, failureStreak: 0 }],
  });
  assert.equal(replayed.routines[0].exercises[0].current_weight, 85);
  assert.equal(replayed.programs[0].routines[0].exercises[0].current_weight, 85);
  assert.equal(replayed.programs[0].next_routine_index, 0);
  assert.equal(replayed.history.length, 1);
});

test("cancel removes only the active session and timer", () => {
  const state = reduce(started(), "CYCLE_SET_STATUS", { exerciseIndex: 0, setIndex: 0 });
  const cancelled = reduce(state, "CANCEL_WORKOUT");
  assert.equal(cancelled.activeSession, null);
  assert.deepEqual(cancelled.restTimer, emptyRestTimer);
  assert.equal(cancelled.programs, state.programs);
  assert.equal(cancelled.history, state.history);
});

test("reducer sessions complete against the real API and match authoritative progression", async () => {
  // Die Datenbank im Arbeitsspeicher hält persönliche Trainingsdaten getrennt.
  process.env.GAINMASTER_DB_PATH = ":memory:";
  process.env.OPENAI_API_KEY = "";
  const { default: app } = await import("../server/index.js");
  const { db } = await import("../server/db.js");
  const server = app.listen(0, "127.0.0.1");
  try {
    await new Promise((resolve, reject) => {
      server.once("listening", resolve);
      server.once("error", reject);
    });
    const baseUrl = `http://127.0.0.1:${server.address().port}/api`;
    const data = await (await fetch(`${baseUrl}/bootstrap`)).json();
    const activeProgram = data.programs.find((program) => program.is_active);
    const nextRoutine = activeProgram.routines[activeProgram.next_routine_index % activeProgram.routines.length];
    let state = reduce(initialState, "LOAD_BOOTSTRAP_DATA", data);
    state = reduce(state, "START_WORKOUT", { routineId: nextRoutine.id, requestId: "reducer-api-test-001" });
    state = reduce(state, "INJECT_WARMUP_SETS", { exerciseIndex: 0, warmupSetsArray: [{ weight: 20, targetReps: 5 }] });
    for (const [exerciseIndex, item] of state.activeSession.exercises.entries()) {
      for (const [setIndex, set] of item.sets.entries()) {
        if (set.setType !== "warmup") state = reduce(state, "CYCLE_SET_STATUS", { exerciseIndex, setIndex });
      }
    }
    // Unmittelbar vor dem Speichern einen Seitenaufruf simulieren.
    const restored = hydrateWorkoutState(JSON.parse(JSON.stringify(state)), null, now + 1000);
    const body = serializeWorkoutSession(restored.activeSession);
    const response = await fetch(`${baseUrl}/workouts/complete`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const result = await response.json();
    assert.equal(response.status, 201, JSON.stringify(result));
    assert.ok(result.progressionChanges.every((change) => Number.isInteger(change.exercise_id)));
    const completed = reduce(state, "COMPLETE_WORKOUT_SUCCESS", result);
    const authoritative = await (await fetch(`${baseUrl}/bootstrap`)).json();
    assert.deepEqual(completed.programs, authoritative.programs);
    assert.equal(completed.history[0].id, authoritative.workouts[0].id);
    assert.equal(result.workout.sets.length, nextRoutine.exercises.reduce((sum, item) => sum + item.target_sets, 0));
    assert.equal(result.workout.request_id, "reducer-api-test-001");
    const duplicate = await fetch(`${baseUrl}/workouts/complete`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    assert.equal(duplicate.status, 200);
    assert.equal((await duplicate.json()).workout.id, result.workout.id);
  } finally {
    if (server.listening) {
      server.closeAllConnections();
      await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    }
    db.close();
  }
});

test("adding a set keeps a trailing AMRAP set last so the AMRAP bonus still applies", () => {
  const amrapRoutine = { ...routine, exercises: [{ ...exercise, progression_type: "amrap", target_sets: 2 }] };
  let state = reduce(initialState, "LOAD_BOOTSTRAP_DATA", { ...structuredClone(bootstrap), programs: [{ ...bootstrap.programs[0], routines: [amrapRoutine] }] });
  state = reduce(state, "START_WORKOUT", { routineId: 10, requestId: "test-session-amrap" });
  state = reduce(state, "ADD_SET", { exerciseIndex: 0 });
  assert.deepEqual(state.activeSession.exercises[0].sets.map((set) => set.setType), ["working", "working", "amrap"]);
});

test("a stored session older than the server's seven-day window is not restored", () => {
  const saved = { version: 2, activeSession: serializeable(started().activeSession, now - 8 * 86400000), restTimer: emptyRestTimer };
  assert.equal(hydrateWorkoutState(saved, null, now).activeSession, null);
  const fresh = { version: 2, activeSession: serializeable(started().activeSession, now - 86400000), restTimer: emptyRestTimer };
  assert.ok(hydrateWorkoutState(fresh, null, now).activeSession);
});

function serializeable(session, startedAt) {
  return { ...session, startedAt: new Date(startedAt).toISOString() };
}


test("Ungültige Satzpositionen verändern weder Training noch laufende Pause", () => {
  const state = reduce(started(), "CYCLE_SET_STATUS", { exerciseIndex: 0, setIndex: 0 });
  for (const type of ["LOG_SET", "UPDATE_SET_DETAILS", "CYCLE_SET_STATUS"]) {
    for (const setIndex of [-1, 0.5, 2, "0", null]) {
      assert.equal(reduce(state, type, { exerciseIndex: 0, setIndex, completedReps: 0 }), state);
    }
  }
});

test("Eine nachträgliche Korrektur lässt das Pausenende und die übrigen Sätze unverändert", () => {
  const position = { exerciseIndex: 0, setIndex: 0 };
  const state = reduce(started(), "LOG_SET", { ...position, weight: 82.5, completedReps: 5 });
  const corrected = reduce(state, "UPDATE_SET_DETAILS", {
    ...position, details: { completedReps: 0, rpe: 9, weight: 82.6 },
  }, now + 5000);
  const [first, second] = corrected.activeSession.exercises[0].sets;
  assert.equal(first.status, "fail");
  assert.equal(first.weight, 82.5);
  assert.equal(first.rpe, 9);
  assert.equal(second, state.activeSession.exercises[0].sets[1]);
  assert.equal(state.activeSession.exercises[0].sets[0].status, "success");
  assert.deepEqual(corrected.restTimer, state.restTimer);
});
