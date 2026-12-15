/**
 * @fileoverview Prüft die Eingabegrenzen des Routinenformulars und die
 * Umwandlung der Formularwerte für die API.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import {
  DOUBLE_RANGE_MESSAGE,
  WEIGHT_STEP_MESSAGE,
  parseNumber,
  progressionPayload,
  validateName,
  validateProgression,
} from "../src/utils/routineValidation.js";
import { progressionRule } from "../src/lib.js";

const valid = {
  current_weight: "80",
  target_sets: "5",
  target_reps_min: "5",
  target_reps_max: "5",
  progression_type: "linear",
  weight_increment: "2.5",
  rest_success_sec: "90",
};

test("names are required and limited to 3 to 60 characters", () => {
  assert.match(validateName(""), /Pflichtfeld/);
  assert.match(validateName("ab"), /3 bis 60/);
  assert.match(validateName("a".repeat(61)), /3 bis 60/);
  assert.match(validateName("<script>"), /Buchstaben/);
  assert.equal(validateName("Upper A · Kraft"), null);
});

test("a valid linear configuration has no errors", () => {
  assert.deepEqual(validateProgression(valid), {});
});

test("weights must be between 0 and 500 kg in 0.25 kg steps", () => {
  assert.equal(validateProgression({ ...valid, current_weight: "81.3" }).current_weight, WEIGHT_STEP_MESSAGE);
  assert.equal(validateProgression({ ...valid, current_weight: "81,25" }).current_weight, undefined);
  assert.match(validateProgression({ ...valid, current_weight: "500.25" }).current_weight, /0 und 500/);
  assert.match(validateProgression({ ...valid, current_weight: "-1" }).current_weight, /0 und 500/);
  assert.match(validateProgression({ ...valid, current_weight: "" }).current_weight, /Pflichtfeld/);
});

test("sets, reps, increment and rest enforce their integer ranges", () => {
  const errors = validateProgression({
    ...valid,
    target_sets: "16",
    target_reps_min: "0",
    target_reps_max: "4.5",
    weight_increment: "0.25",
    rest_success_sec: "5",
  });
  assert.deepEqual(Object.keys(errors).sort(), [
    "rest_success_sec",
    "target_reps_max",
    "target_reps_min",
    "target_sets",
    "weight_increment",
  ]);
  assert.match(validateProgression({ ...valid, rest_success_sec: "601" }).rest_success_sec, /10 und 600/);
  assert.match(validateProgression({ ...valid, weight_increment: "26" }).weight_increment, /0,5 und 25/);
});

test("double progression requires the maximum to exceed the minimum", () => {
  const double = { ...valid, progression_type: "double", target_reps_min: "12", target_reps_max: "12" };
  assert.equal(validateProgression(double).target_reps_max, DOUBLE_RANGE_MESSAGE);
  assert.equal(validateProgression({ ...double, target_reps_min: "8" }).target_reps_max, undefined);
  // Ein festes Ziel ist bei linearer Progression erlaubt, ein Minimum
  // oberhalb des Maximums bleibt ungültig.
  assert.equal(validateProgression({ ...valid, target_reps_min: "6" }).target_reps_max.includes("Maximum"), true);
});

test("payloads contain numbers and rule labels describe the progression", () => {
  assert.equal(parseNumber("2,5"), 2.5);
  assert.deepEqual(progressionPayload(valid), {
    current_weight: 80,
    target_sets: 5,
    target_reps_min: 5,
    target_reps_max: 5,
    progression_type: "linear",
    weight_increment: 2.5,
    rest_success_sec: 90,
  });
  assert.equal(progressionRule({ ...progressionPayload(valid) }), "Linear: +2,5 kg nach 5 × 5");
  assert.equal(
    progressionRule({ progression_type: "double", target_reps_min: 8, target_reps_max: 12, weight_increment: 2.5 }),
    "Double Progression: 8–12 Wdh., dann +2,5 kg",
  );
  assert.equal(progressionRule({ progression_type: "amrap", target_reps_min: 5 }), "AMRAP: 5+ Wdh. im letzten Satz");
});

test("Dezimalfelder akzeptieren Komma und Punkt, aber keine ungültigen oder unendlichen Werte", () => {
  assert.equal(parseNumber("  -,25 "), -0.25);
  assert.equal(parseNumber(".5"), 0.5);
  assert.equal(parseNumber("10."), 10);
  assert.equal(parseNumber("0"), 0);
  for (const value of ["", ".", "-", "2,5.1", "3e2", "8 kg", "1".repeat(500), "2".repeat(5000) + "x"]) {
    assert.ok(Number.isNaN(parseNumber(value)));
  }
});
