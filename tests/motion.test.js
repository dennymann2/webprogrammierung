/**
 * @fileoverview Prüft das Wiedergabetempo der Übungsmodelle ohne Browser.
 */

import assert from "node:assert/strict";
import test from "node:test";
import { repetition } from "../src/models/motion.js";

const exercises = [
  "Squat", "Bench Press", "Deadlift", "Overhead Press", "Barbell Row",
  "Pull-ups", "Incline Dumbbell Press", "Romanian Deadlift", "Lat Pulldown",
  "Leg Press", "Lateral Raise", "Barbell Curl",
];

for (const name of exercises) {
  test(name + " läuft stetig durch eine Wiederholung mit Haltepunkten", () => {
    const rep = repetition(name);
    assert.ok(rep.duration > 3 && rep.duration < 7);
    const start = rep.at(0);
    assert.ok(start === 0 || start === 1);
    let previous = start, low = 0, high = 0, still = 0;
    const step = 1 / 120;
    for (let time = step; time <= rep.duration; time += step) {
      const phase = rep.at(time);
      assert.ok(phase >= 0 && phase <= 1);
      // Bei 120 Bildern pro Sekunde springt die Pose nie sichtbar.
      assert.ok(Math.abs(phase - previous) < 0.03, `Sprung bei ${time.toFixed(2)} s`);
      if (phase === 0) low += step;
      if (phase === 1) high += step;
      if (phase === previous) still += step;
      previous = phase;
    }
    assert.ok(low > 0.3 && high > 0.3, "An beiden Umkehrpunkten hält die Bewegung kurz an");
    assert.ok(Math.abs(rep.at(rep.duration) - start) < 1e-9, "Der Zyklus schließt nahtlos");
    assert.ok(still < rep.duration * 0.45);
  });

  test(name + " setzt die Wiedergabe an der Position des Schiebereglers fort", () => {
    const rep = repetition(name);
    for (const phase of [0, 0.2, 0.5, 0.8, 1]) {
      assert.ok(Math.abs(rep.at(rep.timeOf(phase)) - phase) < 1e-6);
    }
  });
}

test("Die nachgebende Phase dauert länger als die überwindende", () => {
  for (const name of exercises) {
    const rep = repetition(name);
    // Gemessen wird die Zeit, in der sich die Phase in jede Richtung ändert.
    let toEnd = 0, toStart = 0, previous = rep.at(0);
    const step = 1 / 240;
    for (let time = step; time <= rep.duration; time += step) {
      const phase = rep.at(time);
      const away = Math.abs(phase - rep.at(0)) > Math.abs(previous - rep.at(0));
      if (phase !== previous && away) toEnd += step;
      else if (phase !== previous) toStart += step;
      previous = phase;
    }
    const lowering = ["Squat", "Bench Press", "Incline Dumbbell Press", "Romanian Deadlift", "Leg Press"].includes(name);
    const eccentric = lowering ? toEnd : toStart;
    const concentric = lowering ? toStart : toEnd;
    assert.ok(eccentric > concentric, name);
  }
});
