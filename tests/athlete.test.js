/**
 * @fileoverview Prüft die Bewegungen der zwölf Übungen ohne Browser oder
 * Grafikkarte. Three.js berechnet dafür nur die räumlichen Transformationen.
 */

import assert from "node:assert/strict";
import test from "node:test";
import { Scene, Vector3 } from "three";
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

/**
 * Prüft, ob ein Punkt tiefer als zehn Prozent in einen Körperteil eindringt.
 * Kugeln sind skalierte Ellipsoide, Gliedmaßen Drehkörper mit hinterlegtem
 * Radiusverlauf und Schuhe abgerundete Quader.
 * @param {{mesh: !Object, inverse: !Matrix4}} target Körperteil mit der
 *     vorab invertierten Weltmatrix.
 * @param {!Vector3} point Punkt in Weltkoordinaten.
 * @return {boolean} Ob der Punkt im verkleinerten Volumen liegt.
 */
function penetrates({ mesh, inverse }, point) {
  const local = point.clone().applyMatrix4(inverse);
  const { type, userData, parameters } = mesh.geometry;
  if (type === "SphereGeometry") return local.length() < .9;
  if (userData.radius) {
    return Math.abs(local.y) < .46
      && Math.hypot(local.x, local.z) < .9 * userData.radius((local.y + .46) / .92);
  }
  if (parameters?.width) {
    return Math.abs(local.x) < .45 * parameters.width
      && Math.abs(local.y) < .45 * parameters.height
      && Math.abs(local.z) < .45 * parameters.depth;
  }
  return false;
}

/**
 * Verteilt Prüfpunkte über die Oberfläche eines Bauteils in Weltkoordinaten.
 * @param {!Object} mesh Gerät oder Gliedmaße.
 * @return {!Array<!Vector3>} Punkte auf Mantel, Stirnflächen oder Quaderseiten.
 */
function surface(mesh) {
  const { type, userData, parameters } = mesh.geometry;
  let local = [];
  if (type === "CylinderGeometry" || userData.radius) local = mantle();
  else if (type === "LatheGeometry") local = faces();
  else if (parameters?.width) local = sides(parameters);
  return local.map((point) => point.applyMatrix4(mesh.matrixWorld));
}

/**
 * Punkte auf dem Mantel eines Drehkörpers der Länge 1, leicht nach innen
 * versetzt, damit Berührungen nicht als Eindringen zählen.
 * @return {!Array<!Vector3>} Punkte in lokalen Koordinaten.
 */
function mantle() {
  const points = [];
  for (let i = 0; i <= 10; i++) {
    for (let a = 0; a < 8; a++) points.push(new Vector3(.7 * Math.cos(a * Math.PI / 4), i / 10 - .5, .7 * Math.sin(a * Math.PI / 4)));
  }
  return points;
}

/**
 * Punkte auf beiden Stirnflächen und der Mitte einer Scheibe.
 * @return {!Array<!Vector3>} Punkte in lokalen Koordinaten.
 */
function faces() {
  const points = [];
  for (const y of [-.5, 0, .5]) {
    for (const r of [0, .35, .7, 1]) {
      for (let a = 0; a < 16; a++) points.push(new Vector3(r * Math.cos(a * Math.PI / 8), y, r * Math.sin(a * Math.PI / 8)));
    }
  }
  return points;
}

/**
 * Punkte auf allen sechs Seiten eines Quaders.
 * @param {{width: number, height: number, depth: number}} size Kantenlängen.
 * @return {!Array<!Vector3>} Punkte in lokalen Koordinaten.
 */
function sides({ width: w, height: h, depth: d }) {
  const points = [];
  for (let i = 0; i <= 4; i++) {
    for (let j = 0; j <= 4; j++) {
      const u = i / 4 - .5, v = j / 4 - .5;
      points.push(
        new Vector3(u * w, -h / 2, v * d), new Vector3(u * w, h / 2, v * d),
        new Vector3(-w / 2, u * h, v * d), new Vector3(w / 2, u * h, v * d),
        new Vector3(u * w, v * h, -d / 2), new Vector3(u * w, v * h, d / 2),
      );
    }
  }
  return points;
}

/**
 * Stellt die Prüfpaare einer Pose zusammen: Geräte gegen den ganzen Körper,
 * Arme gegen die Beine und die knienahe Hälfte der Oberschenkel gegen Bauch
 * und Brustkorb. Am Hüftgelenk überlappen Oberschenkel und Becken gewollt.
 * @param {!Scene} scene Szene nach dem Aufruf der Posenfunktion.
 * @return {{pairs: !Array, free: function(!Vector3): boolean}} Prüfpaare aus
 *     Bauteil, Zielvolumen und optionalem Bereich sowie ein Filter, der
 *     Punkte am Griff ausnimmt.
 */
function collisionPairs(scene) {
  scene.updateMatrixWorld(true);
  const meshes = [];
  scene.traverse((part) => { if (part.isMesh && part.castShadow) meshes.push(part); });
  const body = meshes.filter((part) => part.material.name === "body");
  const gear = meshes.filter((part) => part.material.name === "gear");
  // Die Hände umschließen den Griff und dürfen ihn deshalb berühren.
  const hands = body.filter((part) => part.name === "hand")
    .map((part) => part.getWorldPosition(new Vector3()));
  const free = (point) => hands.every((hand) => hand.distanceTo(point) > .06);
  const named = (names) => (part) => names.includes(part.geometry.name);
  const volumes = body.map((mesh) => ({ mesh, inverse: mesh.matrixWorld.clone().invert() }));
  const legs = volumes.filter(({ mesh }) => named(["thigh", "calf", "shortsLeg"])(mesh));
  const trunk = volumes.filter(({ mesh }) => ["abdomen", "chest"].includes(mesh.name));
  const pairs = [
    ...gear.map((part) => [part, volumes]),
    ...body.filter(named(["upperArm", "forearm"])).map((part) => [part, legs]),
    ...body.filter(named(["thigh"])).map((part) => [part, trunk, (point) => point.y > 0]),
  ];
  return { pairs, free };
}

/**
 * Sucht den ersten Prüfpunkt, der in einen Körperteil eindringt.
 * @param {!Scene} scene Szene nach dem Aufruf der Posenfunktion.
 * @return {?string} Beschreibung des Treffers oder null.
 */
function firstPenetration(scene) {
  const { pairs, free } = collisionPairs(scene);
  for (const [part, targets, region] of pairs) {
    const local = part.matrixWorld.clone().invert();
    const inside = (point) => !region || region(point.clone().applyMatrix4(local));
    for (const point of surface(part).filter(free).filter(inside)) {
      const hit = targets.find((target) => penetrates(target, point));
      // Die Meldung enthält nur Namen. Ein Mesh im Assert würde die ganze
      // Szene samt Puffern in den Fehlertext schreiben.
      if (hit) return `${part.geometry.name || part.geometry.type} dringt in ${hit.mesh.geometry.name || hit.mesh.geometry.type} ein`;
    }
  }
  return null;
}

for (const name of exercises) {
  test(name + " bewegt Geräte und Arme nicht durch den Körper", { timeout: 20000 }, () => {
    const scene = new Scene();
    const pose = athlete(scene, name);
    for (let step = 0; step <= 20; step++) {
      pose(0, 0, step / 20);
      const hit = firstPenetration(scene);
      assert.equal(hit, null, `Phase ${step / 20}: ${hit}`);
    }
  });
}

test("Leg Press: Die Sohlen liegen in jeder Phase flach auf der Fußplatte", () => {
  const scene = new Scene();
  const pose = athlete(scene, "Leg Press");
  const axis = (mesh) => new Vector3().setFromMatrixColumn(mesh.matrixWorld, 1).normalize();
  for (let step = 0; step <= 10; step++) {
    pose(0.4, 0, step / 10);
    scene.updateMatrixWorld(true);
    const meshes = [];
    scene.traverse((part) => { if (part.isMesh) meshes.push(part); });
    const plate = meshes.find((part) => part.geometry.name === "footplate");
    const soles = meshes.filter((part) => part.geometry.name === "outsole");
    assert.equal(soles.length, 2);
    const normal = axis(plate);
    const front = plate.getWorldPosition(new Vector3()).addScaledVector(normal, -0.03);
    for (const sole of soles) {
      const down = axis(sole).negate();
      // Die Unterseite der Sohle zeigt in die Platte und liegt auf ihr auf.
      assert.ok(down.dot(normal) > Math.cos(Math.PI / 90), "Sohle steht schräg zur Platte");
      const bottom = sole.getWorldPosition(new Vector3()).addScaledVector(down, 0.01);
      const gap = bottom.clone().sub(front).dot(normal);
      assert.ok(Math.abs(gap) < 0.005, `Phase ${step / 10}: Abstand zur Platte ${gap.toFixed(3)} m`);
      const along = bottom.sub(front).projectOnPlane(normal).length();
      assert.ok(along < 0.25, "Fuß steht neben der Platte");
    }
  }
});

/**
 * Misst den Winkel zwischen Schienbein und Fuß beider Beine. 90 Grad
 * entsprechen dem Stand, kleinere Werte einem zum Schienbein gezogenen Fuß.
 * @param {!Scene} scene Szene nach dem Aufruf der Posenfunktion.
 * @return {!Array<number>} Winkel in Grad.
 */
function ankleAngles(scene) {
  scene.updateMatrixWorld(true);
  const meshes = [];
  scene.traverse((part) => { if (part.isMesh) meshes.push(part); });
  const soles = meshes.filter((part) => part.geometry.name === "outsole");
  return meshes.filter((part) => part.geometry.name === "calf").map((calf) => {
    const ankle = calf.getWorldPosition(new Vector3())
      .addScaledVector(new Vector3().setFromMatrixColumn(calf.matrixWorld, 1), 0.5);
    const sole = soles.reduce((best, part) =>
      part.getWorldPosition(new Vector3()).distanceTo(ankle) < best.getWorldPosition(new Vector3()).distanceTo(ankle) ? part : best);
    const shin = new Vector3().setFromMatrixColumn(calf.matrixWorld, 1).normalize().negate();
    const toes = new Vector3().setFromMatrixColumn(sole.matrixWorld, 2).normalize();
    return Math.acos(shin.dot(toes)) * 180 / Math.PI;
  });
}

for (const name of exercises) {
  test(name + " hält das Sprunggelenk in einem natürlichen Winkel", () => {
    const scene = new Scene();
    const pose = athlete(scene, name);
    // Die Beinpresse muss nahe am Stand bleiben, sonst knickt der Fuß an
    // der Platte unnatürlich ab. Bei der Kniebeuge beugt das Gelenk stärker.
    const [low, high] = name === "Leg Press" ? [80, 110] : [55, 130];
    for (let step = 0; step <= 10; step++) {
      pose(0, 0, step / 10);
      for (const angle of ankleAngles(scene)) {
        assert.ok(angle >= low && angle <= high, `Phase ${step / 10}: Sprunggelenk ${angle.toFixed(0)} Grad`);
      }
    }
  });
}

/**
 * Misst eingeschlossene Gelenkwinkel der linken Körperseite. 180 Grad
 * bedeuten gestreckt. Die Rumpfneigung zählt von der Senkrechten.
 * @param {!Scene} scene Szene nach dem Aufruf der Posenfunktion.
 * @return {{knee: number, hip: number, elbow: number, arm: number,
 *     lean: number}} Knie, Hüfte, Ellenbogen, Oberarm gegen Rumpf und
 *     Rumpfneigung in Grad.
 */
function joints(scene) {
  scene.updateMatrixWorld(true);
  const meshes = [];
  scene.traverse((part) => { if (part.isMesh) meshes.push(part); });
  const left = (name) => meshes.filter((part) => part.geometry.name === name)
    .sort((a, b) => a.getWorldPosition(new Vector3()).x - b.getWorldPosition(new Vector3()).x)[0];
  const ends = (mesh) => {
    const axis = new Vector3().setFromMatrixColumn(mesh.matrixWorld, 1);
    const center = mesh.getWorldPosition(new Vector3());
    return [center.clone().addScaledVector(axis, -0.5), center.clone().addScaledVector(axis, 0.5)];
  };
  const degrees = (a, b) => a.angleTo(b) * 180 / Math.PI;
  const [hip, knee] = ends(left("thigh")), [, ankle] = ends(left("calf"));
  const [shoulder, elbow] = ends(left("upperArm")), [, hand] = ends(left("forearm"));
  const center = (name) => meshes.find((part) => part.name === name).getWorldPosition(new Vector3());
  const trunk = center("chest").sub(center("abdomen")).normalize();
  return {
    knee: degrees(hip.clone().sub(knee), ankle.clone().sub(knee)),
    hip: degrees(trunk, knee.clone().sub(hip)),
    elbow: degrees(shoulder.clone().sub(elbow), hand.clone().sub(elbow)),
    arm: degrees(trunk.clone().negate(), elbow.clone().sub(shoulder)),
    lean: degrees(trunk, new Vector3(0, 1, 0)),
  };
}

// Sollbereiche je Übung und Phase. Quellen: Giustino et al. 2024
// (Kniebeuge, eingeschlossene Winkel), Hex-Bar-Studie im IJES 2022
// (Kreuzheben, Knie 105 bis 115 Grad bei erhöhter Stange), Motion-Capture
// zum Bankdrücken (Ellenbogen unten 37 bis 63 Grad), NASM zur Beinpresse
// (unten etwa 90 Grad, oben nicht durchgedrückt) sowie Seitenansichten der
// MuscleWiki-Videos für Rumpfneigung und Endpositionen.
const references = {
  "Squat": { 0: { knee: [170, 180] }, 1: { knee: [50, 75], hip: [40, 70], lean: [35, 50] } },
  "Deadlift": { 0: { knee: [170, 180], lean: [0, 10] }, 1: { knee: [80, 115], lean: [45, 65], elbow: [170, 180] } },
  "Romanian Deadlift": { 0: { knee: [165, 180] }, 1: { knee: [140, 170], lean: [50, 80] } },
  "Barbell Row": { 0: { knee: [135, 165], lean: [40, 70], elbow: [170, 180] }, 1: { elbow: [40, 90] } },
  "Bench Press": { 0: { elbow: [160, 180] }, 1: { elbow: [35, 65] } },
  "Overhead Press": { 1: { elbow: [160, 180], arm: [150, 180] } },
  "Pull-ups": { 0: { elbow: [170, 180], knee: [160, 180] }, 1: { elbow: [40, 75] } },
  "Lat Pulldown": { 0: { elbow: [170, 180] }, 1: { lean: [15, 35], elbow: [55, 90] } },
  "Leg Press": { 0: { knee: [150, 170] }, 1: { knee: [80, 100] } },
  "Lateral Raise": { 1: { arm: [80, 100] } },
  "Barbell Curl": { 0: { elbow: [165, 180] }, 1: { elbow: [35, 65], arm: [0, 25] } },
};

for (const [name, phases] of Object.entries(references)) {
  test(name + " erreicht die Gelenkwinkel der Referenzen", () => {
    const scene = new Scene();
    const pose = athlete(scene, name);
    for (const [phase, limits] of Object.entries(phases)) {
      pose(0, 0, Number(phase));
      const measured = joints(scene);
      for (const [joint, [low, high]] of Object.entries(limits)) {
        const value = measured[joint];
        assert.ok(value >= low && value <= high, `Phase ${phase}: ${joint} ${value.toFixed(0)} Grad, erwartet ${low} bis ${high}`);
      }
    }
  });
}
