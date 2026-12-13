/**
 * @fileoverview Prüft Rekorde, Vergleichszeiträume und Kalenderraster anhand
 * eines festen Trainingsverlaufs.
 */

import test from "node:test";
import assert from "node:assert/strict";
import { estimateOneRepMax } from "../src/utils/workoutMath.js";
import {
  activityByDay, bestSet, exerciseKpis, exerciseSessions, formatDuration,
  monthGrid, muscleGroupBreakdown, niceTicks, summarizeWorkout,
} from "../src/utils/workoutStats.js";

const NOW = Date.parse("2026-10-26T12:00:00Z");
const set = (exercise_id, weight, completed_reps, extra = {}) => ({
  exercise_id, exercise_name: exercise_id === 1 ? "Squat" : exercise_id === 2 ? "Bench Press" : "Pull-ups",
  set_number: 1, set_type: "working", weight, target_reps: 5, completed_reps, is_pr: false, ...extra,
});
const workout = (id, completed_at, sets, total_volume = 1000) => ({
  id, routine_name: "Workout A", completed_at, duration_sec: 3000, total_volume, sets,
});
const exercises = [
  { id: 1, muscle_group: "Legs" },
  { id: 2, muscle_group: "Chest" },
  { id: 3, muscle_group: "Back" },
];
const history = [
  workout(1, "2026-09-20T17:00:00Z", [set(1, 95, 5), set(2, 60, 5)]),
  workout(2, "2026-10-05T17:00:00Z", [set(1, 50, 5, { set_type: "warmup" }), set(1, 100, 5), set(1, 100, 4, { set_number: 2 })]),
  workout(3, "2026-10-24T17:00:00Z", [set(1, 105, 5, { is_pr: true }), set(1, 105, 0, { set_number: 2 }), set(3, 0, 8)], 3000),
];

test("Epley 1RM wird auf ganze kg gerundet; Fehlversuche zählen nicht", () => {
  assert.equal(estimateOneRepMax(100, 5), 117);
  assert.equal(estimateOneRepMax(105, 5), 123);
  assert.equal(estimateOneRepMax(100, 0), 0);
  assert.equal(estimateOneRepMax(0, 10), 0);
});

test("bester Satz nach 1RM, Gleichstand zugunsten des höheren Gewichts", () => {
  assert.deepEqual(pick(bestSet([set(1, 60, 8), set(1, 65, 5)])), [65, 5]); // beide round(76) kg
  assert.deepEqual(pick(bestSet([set(1, 60, 10), set(1, 65, 5)])), [60, 10]);
  assert.deepEqual(pick(bestSet([set(3, 0, 6), set(3, 0, 9)])), [0, 9]);
  assert.equal(bestSet([set(1, 40, 5, { set_type: "warmup" })]), null);
});
const pick = (value) => [value.weight, value.completed_reps];

test("Session-Zusammenfassung: Übungen, Arbeitssätze und PRs", () => {
  const summary = summarizeWorkout(history[2]);
  assert.deepEqual(summary.exercises.map((exercise) => exercise.name), ["Squat", "Pull-ups"]);
  assert.equal(summary.workingSets, 3);
  assert.equal(summary.prCount, 1);
  assert.equal(summary.exercises[0].best.weight, 105);
  assert.equal(summarizeWorkout(history[1]).workingSets, 2);
});

test("Übungsverlauf und KPI-Karten", () => {
  const sessions = exerciseSessions(history, 1);
  assert.deepEqual(sessions.map((session) => session.estimated1RM), [111, 117, 123]);
  assert.deepEqual(sessions.map((session) => session.volume), [475, 900, 525]);
  const kpis = exerciseKpis(history, 1, { now: NOW });
  assert.equal(kpis.estimated1RM.value, 123);
  assert.equal(kpis.maxWeight.value, 105);
  assert.equal(kpis.bestSetVolume.value, 525);
  assert.equal(kpis.bestSetVolume.workoutId, 3);
  // Fenster beginnt am 28.09.; Basis ist die letzte Einheit davor (95 kg).
  assert.equal(kpis.progress.workingWeight, 105);
  assert.equal(kpis.progress.baselineWeight, 95);
  assert.equal(Math.round(kpis.progress.trendPercent * 10) / 10, 10.5);
  assert.equal(exerciseKpis(history, 3, { now: NOW }), null);
});

test("Trend nutzt die erste Einheit im Fenster, wenn es davor keine gibt", () => {
  const kpis = exerciseKpis(history.slice(1), 1, { now: NOW });
  assert.equal(kpis.progress.baselineWeight, 100);
  assert.equal(kpis.progress.trendPercent, 5);
  assert.equal(exerciseKpis(history.slice(2), 1, { now: NOW }).progress.trendPercent, null);
});

test("Muskelgruppen: Arbeitssätze der letzten 30 Tage, alle sechs Gruppen", () => {
  const { rows, total } = muscleGroupBreakdown(history, exercises, { now: NOW });
  assert.equal(total, 4); // Warm-up, 0-Wdh.-Satz und Training vom 20.09. fallen heraus
  assert.deepEqual(rows.map((row) => [row.group, row.sets]), [
    ["Legs", 3], ["Back", 1], ["Chest", 0], ["Shoulders", 0], ["Arms", 0], ["Core", 0],
  ]);
});

test("Heatmap-Stufen relativ zum volumenstärksten Tag", () => {
  const days = activityByDay(history);
  assert.equal(days.size, 3);
  assert.equal([...days.values()].at(-1).level, 4);
  assert.equal([...days.values()][0].level, 2);
});

test("Monatsraster beginnt am Montag und füllt volle Wochen", () => {
  const grid = monthGrid(new Date(2026, 9, 1)); // Oktober 2026, der 1. ist ein Donnerstag
  assert.equal(grid.length, 35);
  assert.deepEqual(grid.slice(0, 4), [null, null, null, grid[3]]);
  assert.equal(grid[3].getDate(), 1);
  assert.equal(grid.filter(Boolean).length, 31);
});

test("Achsenwerte und Dauerformat", () => {
  assert.deepEqual(niceTicks(103, 127, 4), [100, 110, 120, 130]);
  assert.deepEqual(niceTicks(0, 9000, 4), [0, 2500, 5000, 7500, 10000]);
  assert.deepEqual(niceTicks(80, 80, 4), [70, 75, 80, 85, 90]);
  assert.equal(formatDuration(2880), "48 Min.");
  assert.equal(formatDuration(3900), "1 Std. 05 Min.");
});
