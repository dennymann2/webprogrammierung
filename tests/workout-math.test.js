/**
 * @fileoverview Prüft Rundung, Aufwärmsätze und Scheibenbelegung. Eine
 * unabhängige Referenzrechnung kontrolliert die Anzahl der Scheiben.
 */

import test from "node:test";
import assert from "node:assert/strict";
import { calculatePlates, formatCountdown, generateWarmupSets, progressionRuleLabel, roundToStep } from "../src/utils/workoutMath.js";

test("greedy plate loading per side uses the heaviest plates first", () => {
  assert.deepEqual(calculatePlates(100, 20).plates, [25, 15]);
  assert.deepEqual(calculatePlates(142.5, 20).groups, [{ weight: 25, count: 2 }, { weight: 10, count: 1 }, { weight: 1.25, count: 1 }]);
  const empty = calculatePlates(20, 20);
  assert.equal(empty.valid, true);
  assert.deepEqual(empty.plates, []);
  assert.equal(calculatePlates(60, 15).perSide, 22.5);
  assert.equal(calculatePlates(500, 20).loadedWeight, 500);
});

test("unreachable targets report the loadable weight and the remainder", () => {
  const result = calculatePlates(101, 20);
  assert.deepEqual(result.plates, [25, 15]);
  assert.equal(result.loadedWeight, 100);
  assert.equal(result.remainderPerSide, 0.5);
  assert.equal(calculatePlates(15, 20).valid, false);
  assert.equal(calculatePlates("", 20).valid, false);
});

test("commercial rounding to 2.5 kg rounds halves up without float drift", () => {
  assert.equal(roundToStep(61.25), 62.5);
  assert.equal(roundToStep(61.24), 60);
  assert.equal(roundToStep(85), 85);
  assert.equal(roundToStep(0.85 * 55), 47.5);
});

test("warm-up generator: bar × 10, 50 % × 5, 70 % × 3, 85 % × 1", () => {
  assert.deepEqual(generateWarmupSets(100, 20).map(({ weight, targetReps }) => [weight, targetReps]), [[20, 10], [50, 5], [70, 3], [85, 1]]);
  assert.deepEqual(generateWarmupSets(125, 20).map(({ weight }) => weight), [20, 62.5, 87.5, 107.5]);
});

test("warm-ups never repeat the bar or reach the working weight", () => {
  assert.deepEqual(generateWarmupSets(30, 20).map(({ weight }) => weight), [20, 25]);
  assert.deepEqual(generateWarmupSets(20, 20), []);
  assert.deepEqual(generateWarmupSets(40, 0).map(({ weight, targetReps }) => [weight, targetReps]), [[20, 5], [27.5, 3], [35, 1]]);
});

test("progression badge and countdown formatting", () => {
  assert.equal(progressionRuleLabel({ progression_type: "linear", weight_increment: 2.5, target_reps_min: 5, target_reps_max: 5 }), "Linear +2,5 kg");
  assert.equal(progressionRuleLabel({ progression_type: "double", weight_increment: 2.5, target_reps_min: 8, target_reps_max: 12 }), "Double 8–12 Wdh.");
  assert.equal(formatCountdown(84), "01:24");
  assert.equal(formatCountdown(-3), "00:00");
});

test("Greedy liefert für jedes ladbare Gewicht bis 500 kg die minimale Scheibenanzahl", () => {
  // Referenz: dynamische Programmierung über Viertelkilo-Einheiten pro Seite.
  const units = [25, 20, 15, 10, 5, 2.5, 1.25].map((plate) => plate * 4);
  const maxPerSide = (500 - 20) / 2 * 4;
  const fewest = [0];
  for (let i = 1; i <= maxPerSide; i += 1)
    fewest[i] = Math.min(...units.filter((unit) => unit <= i).map((unit) => fewest[i - unit] + 1));
  for (let perSide = 0; perSide <= maxPerSide; perSide += 5) {
    const result = calculatePlates(20 + (perSide / 4) * 2, 20);
    assert.equal(result.plates.length, fewest[perSide], `${perSide / 4} kg pro Seite`);
  }
});
