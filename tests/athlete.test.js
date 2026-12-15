/**
 * @fileoverview Prüft die Bewegungen der zwölf Übungen ohne Browser oder
 * Grafikkarte. Three.js berechnet dafür nur die räumlichen Transformationen.
 */

import assert from "node:assert/strict";
import test from "node:test";
import { Scene } from "three";
import { athlete } from "../src/models/athlete.js";

const exercises = [
  "Squat", "Bench Press", "Deadlift", "Overhead Press", "Barbell Row",
  "Pull-ups", "Incline Dumbbell Press", "Romanian Deadlift", "Lat Pulldown",
  "Leg Press", "Lateral Raise", "Barbell Curl",
];

function readPose(scene) {
  scene.updateMatrixWorld(true);
  const transforms = new Map();
  scene.traverse((part) => {
    if (!part.isMesh) return;
    const matrix = part.matrixWorld.toArray();
    assert.ok(matrix.every(Number.isFinite), "Ungültige Koordinaten");
    transforms.set(part.id, matrix);
  });
  assert.ok(transforms.size > 0, "Das Modell ist leer");
  return transforms;
}

for (const name of exercises) {
  test(name + " bewegt sich und kehrt mit denselben Objekten in die Ausgangslage zurück", () => {
    const scene = new Scene();
    const pose = athlete(scene, name);
    pose(0, 0, 0);
    const start = readPose(scene);
    for (const phase of [0.25, 0.5, 0.75, 1]) {
      pose(0, 0, phase);
      const current = readPose(scene);
      assert.deepEqual([...current.keys()], [...start.keys()]);
      assert.notDeepEqual(current, start);
    }
    pose(0.3, -0.2, 0);
    assert.notDeepEqual(readPose(scene), start);
    pose(0, 0, 0);
    assert.deepEqual(readPose(scene), start);
  });
}
