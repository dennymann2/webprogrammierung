/**
 * @fileoverview Prüft Grenzfälle der Gewichtsreduktion und das Verhalten bei
 * leichteren Arbeitssätzen.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { evaluateProgression } from "../server/progression.js";

const base = {
  progression_type: "linear",
  current_weight: 100,
  target_sets: 3,
  target_reps_min: 5,
  target_reps_max: 5,
  weight_increment: 2.5,
  deload_threshold: 2,
  deload_percent: 10,
  failure_streak: 1,
  equipment: "barbell",
  bar_weight: 20,
};
const sets = (reps, weight = base.current_weight, count = 3) =>
  Array.from({ length: count }, (_, index) => ({ set_type: "working", set_number: index + 1, weight, completed_reps: reps }));

test("a regular deload drops by the configured percentage, rounded to 2.5 kg", () => {
  const result = evaluateProgression(base, sets(3));
  assert.deepEqual([result.action, result.newWeight, result.failureStreak], ["deload", 90, 0]);
});

test("light dumbbells still deload by at least one step instead of staying put", () => {
  const config = { ...base, current_weight: 7.5, weight_increment: 1, equipment: "dumbbell", bar_weight: 0 };
  const result = evaluateProgression(config, sets(3, 7.5));
  assert.equal(result.action, "deload");
  assert.equal(result.newWeight, 6.5);
});

test("a barbell never deloads below the empty bar", () => {
  const atBar = evaluateProgression({ ...base, current_weight: 20 }, sets(3, 20));
  assert.deepEqual([atBar.action, atBar.newWeight], ["maintain", 20]);
  const nearBar = evaluateProgression({ ...base, current_weight: 22.5 }, sets(3, 22.5));
  assert.equal(nearBar.newWeight, 20);
});

test("hitting the reps with less than the working weight does not raise the target", () => {
  const result = evaluateProgression({ ...base, failure_streak: 0 }, sets(5, 60));
  assert.deepEqual([result.action, result.newWeight], ["maintain", 100]);
  assert.equal(evaluateProgression({ ...base, failure_streak: 0 }, sets(5)).newWeight, 102.5);
});
