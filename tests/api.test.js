/**
 * @fileoverview Prüft die HTTP-Schnittstelle mit einer eigenen
 * SQLite-Datenbank. Die Umgebungsvariablen müssen vor dem ersten Import der
 * Anwendung gesetzt sein.
 */

import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { after, before, describe, test } from "node:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

// Jeder Testlauf verwendet ein eigenes temporäres Verzeichnis.
const testDirectory = await mkdtemp(join(tmpdir(), "gainmaster-tests-"));
process.env.GAINMASTER_DB_PATH = join(testDirectory, "gainmaster.db");
// Der leere Eintrag verhindert, dass dotenv einen echten API-Schlüssel lädt.
process.env.OPENAI_API_KEY = "";

let server;
let baseUrl;
let database;

before(async () => {
  const { default: app } = await import("../server/index.js");
  database = (await import("../server/db.js")).db;
  server = app.listen(0, "127.0.0.1");
  await new Promise((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server?.listening) {
    server.closeAllConnections();
    await new Promise((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
  }
  database?.close();
  await rm(testDirectory, { recursive: true, force: true });
});

/**
 * Sendet eine Anfrage an die Testinstanz und liest die JSON-Antwort.
 * @param {string} path Pfad relativ zu /api.
 * @param {string=} method HTTP-Methode, standardmäßig GET.
 * @param {*=} body Optionaler JSON-Inhalt.
 * @return {!Promise<{status: number, data: *}>} Statuscode und dekodierter
 *     Inhalt.
 */
async function request(path, method = "GET", body) {
  const response = await fetch(`${baseUrl}/api${path}`, {
    method,
    headers: body === undefined ? {} : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await response.json();
  return { status: response.status, data };
}

/**
 * Verarbeitet auch die leere Antwort eines erfolgreichen Löschvorgangs.
 * @param {string} path Pfad der Ressource relativ zu /api.
 * @return {!Promise<number>} HTTP-Statuscode ohne Auswertung des Inhalts.
 */
async function remove(path) {
  return (await fetch(`${baseUrl}/api${path}`, { method: "DELETE" })).status;
}

async function bootstrap() {
  const response = await request("/bootstrap");
  assert.equal(response.status, 200);
  return response.data;
}

function activeProgram(data) {
  const program = data.programs.find((item) => item.is_active);
  assert.ok(program, "An active training program must exist.");
  return program;
}

function findConfig(data, id) {
  return data.programs
    .flatMap((program) => program.routines)
    .flatMap((routine) => routine.exercises)
    .find((exercise) => exercise.id === id);
}

async function patchConfig(id, values) {
  const response = await request(`/routine-exercises/${id}`, "PATCH", values);
  assert.equal(response.status, 200, JSON.stringify(response.data));
}

/**
 * Setzt alle Übungen auf ein einheitliches Schema. Die abweichenden Werte des
 * Testfalls gelten nur für die erste Übung.
 * @param {!Object=} config Abweichende Vorgaben der ersten Übung.
 * @return {!Promise<!Object>} Neu geladene Routine nach allen Änderungen.
 */
async function configureRoutine(config = {}) {
  const data = await bootstrap();
  const routine = activeProgram(data).routines[0];
  for (const [index, exercise] of routine.exercises.entries()) {
    await patchConfig(exercise.id, {
      progression_type: "none",
      current_weight: 40,
      target_sets: 2,
      target_reps_min: 5,
      target_reps_max: 5,
      weight_increment: 2.5,
      deload_threshold: 2,
      deload_percent: 10,
      ...(index === 0 ? config : {}),
    });
  }
  const updated = await bootstrap();
  return activeProgram(updated).routines.find((item) => item.id === routine.id);
}

/**
 * Erstellt ein vollständiges Trainingsprotokoll mit erreichten Satzzielen als
 * Ausgangspunkt für einzelne Testfälle.
 * @param {!Object} routine Trainingsvorgaben aus der Testdatenbank.
 * @param {!Object=} overrides Abweichende Felder für den jeweiligen Test.
 * @return {!Object} Anfragedaten für den Trainingsabschluss.
 */
function workoutPayload(routine, overrides = {}) {
  return {
    routine_id: routine.id,
    started_at: new Date(Date.now() - 45 * 60 * 1000).toISOString(),
    notes: "Integrationstest",
    sets: routine.exercises.flatMap((exercise) =>
      Array.from({ length: exercise.target_sets }, (_, index) => ({
        exercise_id: exercise.exercise_id,
        set_number: index + 1,
        set_type: "working",
        weight: exercise.current_weight,
        target_reps: exercise.target_reps_min,
        completed_reps: exercise.target_reps_min,
        rpe: 8,
      })),
    ),
    ...overrides,
  };
}

function firstExerciseSets(payload, routine, transform) {
  payload.sets = payload.sets.map((set) =>
    set.exercise_id === routine.exercises[0].exercise_id ? transform(set) : set,
  );
  return payload;
}

async function complete(payload) {
  const response = await request("/workouts/complete", "POST", payload);
  assert.ok(
    [200, 201].includes(response.status),
    JSON.stringify(response.data),
  );
  assert.ok(response.data.workout?.id);
  assert.ok(Array.isArray(response.data.workout.sets));
  assert.ok(Array.isArray(response.data.progressionChanges));
  assert.ok(Array.isArray(response.data.newPRs));
  return response.data;
}

function assertValidation(response, field) {
  assert.equal(response.status, 400, JSON.stringify(response.data));
  assert.ok(response.data.errors && typeof response.data.errors === "object");
  const matchingKey = Object.keys(response.data.errors).find(
    (key) => key === field || key.endsWith(`.${field}`),
  );
  assert.ok(
    matchingKey,
    `Missing validation field ${field}: ${JSON.stringify(response.data)}`,
  );
  assert.equal(typeof response.data.errors[matchingKey], "string");
  assert.ok(
    response.data.errors[matchingKey].length > 10,
    "Validation needs a concrete German message.",
  );
}

describe("Gainmaster API integration", { concurrency: false }, () => {
  test("first startup seeds both programs, twelve exercises and eight populated historical workouts", async () => {
    const data = await bootstrap();
    assert.equal(data.programs.length, 2);
    assert.equal(data.exercises.length, 12);
    assert.equal(data.workouts.length, 8);
    assert.equal(
      data.programs.filter((program) => program.is_active).length,
      1,
    );
    assert.ok(
      data.programs.some((program) => program.name === "StrongLifts 5x5"),
    );
    assert.ok(
      data.programs.some(
        (program) => program.name === "Gainmaster Upper/Lower Split",
      ),
    );
    for (const program of data.programs) {
      assert.ok(program.routines.length >= 2);
      for (const routine of program.routines) {
        assert.ok(routine.exercises.length > 0);
        assert.ok(
          routine.exercises.every(
            (exercise) =>
              exercise.exercise_id && exercise.name && exercise.target_sets > 0,
          ),
        );
      }
    }
    const timestamps = data.workouts.map((workout) =>
      Date.parse(workout.completed_at),
    );
    assert.ok(timestamps.every(Number.isFinite));
    assert.ok(
      Math.max(...timestamps) - Math.min(...timestamps) >=
        21 * 24 * 60 * 60 * 1000,
    );
    assert.ok(Math.min(...timestamps) >= Date.now() - 29 * 24 * 60 * 60 * 1000);
    assert.ok(
      data.workouts.every(
        (workout) => workout.sets.length > 0 && workout.total_volume > 0,
      ),
    );
    assert.ok(
      data.workouts.flatMap((workout) => workout.sets).some((set) => set.is_pr),
    );
  });

  test("Einzelabruf und Statistik stimmen mit dem geladenen Verlauf überein", async () => {
    const { workouts } = await bootstrap();
    const [detail, overview] = await Promise.all([
      request("/workouts/" + workouts[0].id),
      request("/analytics"),
    ]);
    assert.equal(detail.status, 200);
    assert.deepEqual(detail.data, workouts[0]);
    assert.equal(overview.status, 200);
    assert.deepEqual(overview.data.workouts, workouts);
    assert.equal(overview.data.totalVolume, workouts.reduce((sum, item) => sum + item.total_volume, 0));
    const sets = workouts.flatMap((item) => item.sets)
      .filter((set) => set.set_type !== "warmup" && set.completed_reps > 0);
    const ids = new Set(sets.map((set) => set.exercise_id));
    assert.equal(overview.data.records.length, ids.size);
    for (const record of overview.data.records) {
      const exercise = sets.filter((set) => set.exercise_id === record.exercise_id);
      assert.equal(record.max_weight, Math.max(...exercise.map((set) => set.weight)));
      const estimates = exercise.map((set) => set.weight * (1 + set.completed_reps / 30));
      assert.ok(Math.abs(record.estimated_1rm - Math.max(...estimates)) < 1e-8);
    }
  });

  test("Ungültige Kennungen und fehlende Trainings liefern unterschiedliche HTTP-Fehler", async () => {
    const [invalid, missing, unknown] = await Promise.all([
      request("/workouts/abc"), request("/workouts/999999"), request("/unbekannt"),
    ]);
    assert.equal(invalid.status, 400);
    assert.equal(missing.status, 404);
    assert.ok(missing.data.errors.id);
    assert.equal(unknown.status, 404);
    assert.ok(unknown.data.errors.route);
  });

  test("Fehlerhaftes und zu großes JSON verändert den Übungskatalog nicht", async () => {
    const { exercises } = await bootstrap();
    const submit = (body) => fetch(baseUrl + "/api/exercises", {
      method: "POST", headers: { "Content-Type": "application/json" }, body,
    });
    const invalid = await submit("{");
    const large = await submit(JSON.stringify({ name: "x".repeat(256 * 1024) }));
    assert.equal(invalid.status, 400);
    assert.equal(large.status, 413);
    assert.ok((await invalid.json()).errors.body);
    assert.ok((await large.json()).errors.body);
    assert.deepEqual((await bootstrap()).exercises, exercises);
  });

  test("exercise names reject short, long and injection input with field errors", async () => {
    for (const name of ["ab", "a".repeat(61), "<script>alert(1)</script>"]) {
      assertValidation(
        await request("/exercises", "POST", {
          name,
          muscle_group: "Back",
          equipment: "cable",
        }),
        "name",
      );
    }
    const response = await request("/exercises", "POST", {
      name: "Cable Face Pull",
      muscle_group: "Shoulders",
      equipment: "cable",
    });
    assert.ok(
      [200, 201].includes(response.status),
      JSON.stringify(response.data),
    );
    assert.ok(
      (await bootstrap()).exercises.some(
        (exercise) => exercise.name === "Cable Face Pull",
      ),
    );
  });

  test("routine exercise settings enforce numeric limits, quarter kilograms and rep ranges", async () => {
    const routine = activeProgram(await bootstrap()).routines[0];
    const id = routine.exercises[0].id;
    const invalidCases = [
      [{ current_weight: -0.25 }, "current_weight"],
      [{ current_weight: 500.25 }, "current_weight"],
      [{ current_weight: 80.1 }, "current_weight"],
      [{ current_weight: "80" }, "current_weight"],
      [{ target_sets: 0 }, "target_sets"],
      [{ target_sets: 16 }, "target_sets"],
      [{ target_sets: 2.5 }, "target_sets"],
      [{ target_reps_min: 0 }, "target_reps_min"],
      [{ target_reps_max: 101 }, "target_reps_max"],
      [{ target_reps_min: 12, target_reps_max: 8 }, "target_reps_max"],
      [{ weight_increment: 0.25 }, "weight_increment"],
      [{ weight_increment: 25.5 }, "weight_increment"],
    ];
    for (const [values, field] of invalidCases) {
      assertValidation(
        await request(`/routine-exercises/${id}`, "PATCH", values),
        field,
      );
    }
    await patchConfig(id, {
      current_weight: 80.25,
      target_sets: 15,
      target_reps_min: 1,
      target_reps_max: 100,
      weight_increment: 0.5,
    });
    assert.equal(findConfig(await bootstrap(), id).current_weight, 80.25);
  });

  test("routine creation validates every nested prescription before saving", async () => {
    const before = await bootstrap();
    const program = before.programs.find((item) => !item.is_active);
    const body = {
      program_id: program.id,
      name: "Zusatztraining",
      exercises: [
        {
          exercise_id: before.exercises[0].id,
          target_sets: 3,
          target_reps_min: 8,
          target_reps_max: 12,
          current_weight: 40,
          weight_increment: 2.5,
        },
      ],
    };
    assertValidation(
      await request("/routines", "POST", {
        ...body,
        exercises: [{ ...body.exercises[0], current_weight: 40.1 }],
      }),
      "current_weight",
    );
    assert.deepEqual((await bootstrap()).programs, before.programs);
    const result = await request("/routines", "POST", body);
    assert.ok([200, 201].includes(result.status), JSON.stringify(result.data));
    const savedProgram = (await bootstrap()).programs.find(
      (item) => item.id === program.id,
    );
    assert.equal(savedProgram.routines.length, program.routines.length + 1);
    assert.equal(savedProgram.routines.at(-1).exercises[0].current_weight, 40);
  });

  test("linear progression increases only after every working set meets the minimum", async () => {
    const routine = await configureRoutine({
      progression_type: "linear",
      current_weight: 80,
    });
    const result = await complete(workoutPayload(routine));
    const config = findConfig(await bootstrap(), routine.exercises[0].id);
    assert.equal(config.current_weight, 82.5);
    assert.equal(config.failure_streak, 0);
    assert.ok(
      result.progressionChanges.some(
        (change) =>
          change.exerciseName === routine.exercises[0].name &&
          change.oldWeight === 80 &&
          change.newWeight === 82.5 &&
          change.action === "increase",
      ),
    );
  });

  test("two failed workouts trigger a 10 percent deload rounded to 2.5 kilograms", async () => {
    const routine = await configureRoutine({
      progression_type: "linear",
      current_weight: 80,
    });
    const payload = firstExerciseSets(
      workoutPayload(routine),
      routine,
      (set) => ({ ...set, completed_reps: set.set_number === 2 ? 4 : 5 }),
    );
    const first = await complete(payload);
    let config = findConfig(await bootstrap(), routine.exercises[0].id);
    assert.equal(config.current_weight, 80);
    assert.equal(config.failure_streak, 1);
    assert.ok(
      first.progressionChanges.some(
        (change) =>
          change.exerciseName === routine.exercises[0].name &&
          change.action === "maintain",
      ),
    );
    const second = await complete(payload);
    config = findConfig(await bootstrap(), routine.exercises[0].id);
    assert.equal(config.current_weight, 72.5);
    assert.equal(config.failure_streak, 0);
    assert.ok(
      second.progressionChanges.some(
        (change) =>
          change.exerciseName === routine.exercises[0].name &&
          change.action === "deload",
      ),
    );
  });

  test("double progression maintains weight at minimum and increases only at maximum reps", async () => {
    const routine = await configureRoutine({
      progression_type: "double",
      current_weight: 60,
      target_reps_min: 8,
      target_reps_max: 12,
    });
    await complete(workoutPayload(routine));
    let config = findConfig(await bootstrap(), routine.exercises[0].id);
    assert.equal(config.current_weight, 60);
    assert.equal(config.failure_streak, 0);
    await complete(
      firstExerciseSets(workoutPayload(routine), routine, (set) => ({
        ...set,
        completed_reps: set.set_number === 2 ? 11 : 12,
      })),
    );
    config = findConfig(await bootstrap(), routine.exercises[0].id);
    assert.equal(config.current_weight, 60);
    await complete(
      firstExerciseSets(workoutPayload(routine), routine, (set) => ({
        ...set,
        completed_reps: 12,
      })),
    );
    config = findConfig(await bootstrap(), routine.exercises[0].id);
    assert.equal(config.current_weight, 62.5);
    assert.equal(config.target_reps_min, 8);
  });

  test("AMRAP bonus uses the final working set and doubles the increment at three extra reps", async () => {
    let routine = await configureRoutine({
      progression_type: "amrap",
      current_weight: 50,
    });
    await complete(
      firstExerciseSets(workoutPayload(routine), routine, (set) => ({
        ...set,
        set_type: set.set_number === 2 ? "amrap" : "working",
        completed_reps: set.set_number === 2 ? 8 : 5,
      })),
    );
    assert.equal(
      findConfig(await bootstrap(), routine.exercises[0].id).current_weight,
      55,
    );
    routine = await configureRoutine({
      progression_type: "amrap",
      current_weight: 50,
    });
    await complete(
      firstExerciseSets(workoutPayload(routine), routine, (set) => ({
        ...set,
        set_type: set.set_number === 1 ? "amrap" : "working",
        completed_reps: set.set_number === 1 ? 8 : 5,
      })),
    );
    assert.equal(
      findConfig(await bootstrap(), routine.exercises[0].id).current_weight,
      52.5,
    );
  });

  test("PRs compare Epley estimates with historical maxima and exclude warmup sets", async () => {
    const routine = await configureRoutine({
      progression_type: "none",
      current_weight: 200,
    });
    const targetExercise = routine.exercises[0].exercise_id;
    const firstPayload = firstExerciseSets(
      workoutPayload(routine),
      routine,
      (set) => ({ ...set, completed_reps: 6 }),
    );
    const first = await complete(firstPayload);
    assert.ok(
      first.workout.sets.some(
        (set) => set.exercise_id === targetExercise && set.is_pr,
      ),
    );
    const repeatPayload = workoutPayload(routine);
    repeatPayload.sets.push({
      exercise_id: targetExercise,
      set_number: 3,
      set_type: "warmup",
      weight: 500,
      target_reps: 100,
      completed_reps: 100,
      rpe: 1,
    });
    const repeat = await complete(repeatPayload);
    assert.ok(
      repeat.workout.sets
        .filter((set) => set.exercise_id === targetExercise)
        .every((set) => !set.is_pr),
    );
    const tie = await complete(firstPayload);
    assert.ok(
      tie.workout.sets
        .filter((set) => set.exercise_id === targetExercise)
        .every((set) => !set.is_pr),
      "Tying a historical maximum is not a new PR.",
    );
  });

  test("a low-rep warmup does not block progression from successful working sets", async () => {
    const routine = await configureRoutine({
      progression_type: "linear",
      current_weight: 80,
    });
    const payload = workoutPayload(routine);
    payload.sets.unshift({
      exercise_id: routine.exercises[0].exercise_id,
      set_number: 3,
      set_type: "warmup",
      weight: 20,
      target_reps: 5,
      completed_reps: 1,
      rpe: 2,
    });
    const result = await complete(payload);
    assert.equal(
      findConfig(await bootstrap(), routine.exercises[0].id).current_weight,
      82.5,
    );
    assert.equal(
      Boolean(
        result.workout.sets.find((set) => set.set_type === "warmup").is_pr,
      ),
      false,
    );
  });

  test("successful completion rotates the active program and persists history and volume", async () => {
    const routine = await configureRoutine();
    const before = await bootstrap();
    const program = activeProgram(before);
    const result = await complete(workoutPayload(routine));
    const after = await bootstrap();
    assert.equal(
      activeProgram(after).next_routine_index,
      (program.next_routine_index + 1) % program.routines.length,
    );
    assert.equal(after.workouts.length, before.workouts.length + 1);
    const workout = after.workouts.find(
      (item) => item.id === result.workout.id,
    );
    assert.equal(workout.notes, "Integrationstest");
    assert.ok(workout.duration_sec >= 2690 && workout.duration_sec <= 2710);
    assert.equal(
      workout.total_volume,
      workout.sets.reduce(
        (sum, set) => sum + set.weight * set.completed_reps,
        0,
      ),
    );
  });

  test("invalid partial and malformed workouts leave history, progression and rotation unchanged", async () => {
    const routine = await configureRoutine({
      progression_type: "linear",
      current_weight: 80,
    });
    const before = await bootstrap();
    const partial = workoutPayload(routine);
    partial.sets = partial.sets.filter(
      (set) => set.exercise_id === routine.exercises[0].exercise_id,
    );
    const malformed = workoutPayload(routine);
    malformed.sets[malformed.sets.length - 1].completed_reps = -1;
    const duplicate = workoutPayload(routine);
    duplicate.sets[1].set_number = duplicate.sets[0].set_number;
    for (const payload of [partial, malformed, duplicate]) {
      const response = await request("/workouts/complete", "POST", payload);
      assert.equal(response.status, 400, JSON.stringify(response.data));
      assert.ok(response.data.errors);
      const after = await bootstrap();
      assert.equal(after.workouts.length, before.workouts.length);
      assert.deepEqual(after.programs, before.programs);
    }
  });

  test("request ids prevent double-saving a workout and double-applying progression", async () => {
    const routine = await configureRoutine({
      progression_type: "linear",
      current_weight: 80,
    });
    const before = await bootstrap();
    const payload = workoutPayload(routine, {
      request_id: "integration-idempotency-001",
    });
    const first = await complete(payload);
    const replay = await complete(payload);
    const after = await bootstrap();
    assert.equal(replay.workout.id, first.workout.id);
    assert.equal(after.workouts.length, before.workouts.length + 1);
    assert.equal(
      findConfig(after, routine.exercises[0].id).current_weight,
      82.5,
    );
    const conflict = await request("/workouts/complete", "POST", {
      ...payload,
      sets: payload.sets.map((set, index) =>
        index === 0 ? { ...set, completed_reps: set.completed_reps + 1 } : set,
      ),
    });
    assert.equal(conflict.status, 409);
    assert.ok(conflict.data.errors.request_id);
    assert.deepEqual((await bootstrap()).programs, after.programs);
    assert.equal((await bootstrap()).workouts.length, after.workouts.length);
  });

  test("the local generator returns an equipment-compatible preview without saving it", async () => {
    const before = await bootstrap();
    const result = await request("/ai/generate-routine", "POST", {
      prompt: "Einsteiger Ganzkörpertraining ohne Geräte",
      daysPerWeek: 3,
      equipment: "bodyweight",
      goal: "fullbody",
    });
    assert.equal(result.status, 200, JSON.stringify(result.data));
    assert.equal(result.data.source, "rules");
    assert.equal(result.data.fallback, true);
    assert.equal(result.data.draft.routines.length, 3);
    for (const routine of result.data.draft.routines) {
      assert.ok(routine.exercises.length >= 3);
      assert.ok(
        routine.exercises.every(
          (exercise) =>
            exercise.equipment === "bodyweight" &&
            exercise.current_weight === 0 &&
            exercise.progression_type,
        ),
      );
    }
    assert.deepEqual((await bootstrap()).programs, before.programs);
  });

  test("saving a generated preview validates it again, stores and activates the program", async () => {
    const before = await bootstrap();
    const { data } = await request("/ai/generate-routine", "POST", {
      prompt: "3 Tage Push Pull Legs mit Fokus auf Bankdrücken und Schultern",
      daysPerWeek: 3,
      equipment: "all",
      goal: "muscle",
    });
    assert.deepEqual(
      data.draft.routines.map((routine) => routine.name.split(" ")[0]),
      ["Push", "Pull", "Legs"],
    );
    const tampered = structuredClone(data.draft);
    tampered.routines[0].exercises[0].current_weight = 81.3;
    tampered.routines[0].exercises[1].name = "<script>Unknown</script>";
    const rejected = await request("/ai/save-program", "POST", {
      program: tampered,
      activate: true,
    });
    assertValidation(rejected, "current_weight");
    assert.ok(rejected.data.errors["routines.0.exercises.1.name"]);
    assert.deepEqual((await bootstrap()).programs, before.programs);

    const saved = await request("/ai/save-program", "POST", {
      program: data.draft,
      activate: true,
    });
    assert.equal(saved.status, 201, JSON.stringify(saved.data));
    const after = await bootstrap();
    assert.equal(after.programs.length, before.programs.length + 1);
    assert.equal(activeProgram(after).id, saved.data.program.id);
    assert.equal(activeProgram(after).routines.length, 3);
    // Das ursprünglich aktive Programm für die übrigen Tests wiederherstellen.
    await request(`/programs/${activeProgram(before).id}/activate`, "POST");
  });

  test("invalid generator input returns field errors and does not create a program", async () => {
    const before = await bootstrap();
    const result = await request("/ai/generate-routine", "POST", {
      prompt: "Plan",
      daysPerWeek: 0,
      equipment: "all",
      goal: "muscle",
    });
    assertValidation(result, "daysPerWeek");
    assert.equal((await bootstrap()).programs.length, before.programs.length);
  });

  test("Wger returns clearly marked usable fallback results when the external request fails", async (context) => {
    const originalFetch = globalThis.fetch;
    context.mock.method(globalThis, "fetch", (url, options) => {
      if (new URL(url).hostname === "wger.de")
        return Promise.reject(new Error("Simulated offline connection"));
      return originalFetch(url, options);
    });
    const result = await request("/external/wger?query=squat");
    assert.equal(result.status, 200);
    assert.equal(result.data.fallback, true);
    assert.equal(result.data.source, "fallback");
    assert.ok(result.data.message);
    assert.ok(result.data.exercises.length > 0);
    assert.ok(
      result.data.exercises.some((exercise) => exercise.name === "Squat"),
    );
    assert.ok(
      result.data.exercises.every(
        (exercise) =>
          exercise.name && exercise.muscle_group && exercise.equipment,
      ),
    );
  });
  test("a shared linear lift keeps one working weight across the program's routines", async () => {
    let data = await bootstrap();
    const [workoutA, workoutB] = activeProgram(data).routines;
    const squatA = workoutA.exercises.find((exercise) => exercise.name === "Squat");
    const squatB = () =>
      activeProgram(data).routines[1].exercises.find((exercise) => exercise.name === "Squat");
    await patchConfig(squatA.id, {
      progression_type: "linear",
      current_weight: 100,
      target_sets: squatB().target_sets,
      target_reps_min: 5,
      target_reps_max: 5,
    });
    data = await bootstrap();
    assert.equal(squatB().current_weight, 100);
    const routineA = activeProgram(data).routines[0];
    const result = await complete(workoutPayload(routineA));
    data = await bootstrap();
    assert.equal(findConfig(data, squatA.id).current_weight, 102.5);
    assert.equal(squatB().current_weight, 102.5);
    assert.equal(squatB().routine_id, workoutB.id);
    assert.ok(
      result.progressionChanges.some(
        (change) => change.exerciseName === "Squat" && change.newWeight === 102.5,
      ),
    );
    // Die Kniebeuge im anderen Programm hat eine eigene Progression.
    const otherSquat = data.programs
      .find((program) => !program.is_active && program.name.includes("Upper/Lower"))
      .routines.flatMap((routine) => routine.exercises)
      .find((exercise) => exercise.name === "Squat");
    assert.equal(otherSquat.current_weight, 70);
  });

  test("Wger live search uses exerciseinfo and maps the response", async (context) => {
    const originalFetch = globalThis.fetch;
    let requested;
    context.mock.method(globalThis, "fetch", (url, options) => {
      if (new URL(url).hostname !== "wger.de") return originalFetch(url, options);
      requested = new URL(url);
      return Promise.resolve(
        new Response(
          JSON.stringify({
            count: 1,
            results: [
              {
                id: 73,
                category: { id: 11, name: "Chest" },
                equipment: [{ id: 1, name: "Barbell" }],
                translations: [
                  { language: 1, name: "Bankdrücken", description: "<p>DE</p>" },
                  { language: 2, name: "Bench Press", description: "<p>Lay down on a bench.</p>" },
                ],
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      );
    });
    const result = await request("/external/wger?query=bench");
    assert.equal(requested.pathname, "/api/v2/exerciseinfo/");
    assert.equal(requested.searchParams.get("name__search"), "bench");
    assert.equal(result.status, 200);
    assert.equal(result.data.fallback, false);
    assert.equal(result.data.source, "wger");
    assert.deepEqual(result.data.exercises[0], {
      name: "Bench Press",
      muscle_group: "Chest",
      equipment: "barbell",
      bar_weight: 20,
      description: "Lay down on a bench.",
      external_id: 73,
      category: "Chest",
      equipment_labels: ["Barbell"],
    });
  });
  test("double progression needs a real rep range and rest times stay between 10 and 600 seconds", async () => {
    const routine = activeProgram(await bootstrap()).routines[0];
    const id = routine.exercises[0].id;
    const doubleRange = await request(`/routine-exercises/${id}`, "PATCH", {
      progression_type: "double",
      target_reps_min: 10,
      target_reps_max: 10,
    });
    assertValidation(doubleRange, "target_reps_max");
    assert.match(doubleRange.data.errors.target_reps_max, /Double Progression/);
    assertValidation(
      await request(`/routine-exercises/${id}`, "PATCH", { current_weight: 81.3 }),
      "current_weight",
    );
    for (const rest_success_sec of [5, 601, 30.5])
      assertValidation(
        await request(`/routine-exercises/${id}`, "PATCH", { rest_success_sec }),
        "rest_success_sec",
      );
    // Bei linearer Progression ist ein festes Wiederholungsziel zulässig.
    await patchConfig(id, {
      progression_type: "linear",
      target_reps_min: 5,
      target_reps_max: 5,
      rest_success_sec: 600,
    });
  });

  test("a routine can be renamed, reordered and changed in one validated update", async () => {
    const data = await bootstrap();
    const program = data.programs.find((item) => !item.is_active);
    const routine = program.routines[0];
    const [first, second, ...rest] = routine.exercises;
    const config = ({ id, routine_id, name, muscle_group, equipment, bar_weight, sort_order, failure_streak, ...values }) => values;
    const body = {
      name: "Upper A · Bearbeitet",
      exercises: [
        { ...config(second), current_weight: 52.5 },
        config(first),
        ...rest.slice(0, -1).map(config),
      ],
    };
    const invalid = await request(`/routines/${routine.id}`, "PUT", {
      ...body,
      name: "ab",
    });
    assertValidation(invalid, "name");
    assert.deepEqual((await bootstrap()).programs, data.programs);
    const result = await request(`/routines/${routine.id}`, "PUT", body);
    assert.equal(result.status, 200, JSON.stringify(result.data));
    assert.equal(result.data.name, "Upper A · Bearbeitet");
    assert.deepEqual(
      result.data.exercises.map((exercise) => exercise.exercise_id),
      body.exercises.map((exercise) => exercise.exercise_id),
    );
    assert.equal(result.data.exercises[0].current_weight, 52.5);
    assert.equal(result.data.exercises[0].id, second.id);
  });

  test("a custom exercise and its progression rule are added to a routine atomically", async () => {
    const data = await bootstrap();
    const routine = data.programs.find((item) => !item.is_active).routines[1];
    const config = {
      target_sets: 3,
      target_reps_min: 10,
      target_reps_max: 15,
      current_weight: 12.5,
      progression_type: "double",
      weight_increment: 1,
      rest_success_sec: 75,
    };
    const invalid = await request(`/routines/${routine.id}/exercises`, "POST", {
      ...config,
      target_reps_max: 10,
      exercise: { name: "Cable Kickback", muscle_group: "Legs", equipment: "cable" },
    });
    assertValidation(invalid, "target_reps_max");
    assert.ok(
      !(await bootstrap()).exercises.some((item) => item.name === "Cable Kickback"),
    );
    const result = await request(`/routines/${routine.id}/exercises`, "POST", {
      ...config,
      exercise: {
        name: "Cable Kickback",
        muscle_group: "Legs",
        equipment: "cable",
        description: "Hüfte strecken.",
      },
    });
    assert.equal(result.status, 201, JSON.stringify(result.data));
    const added = result.data.exercises.at(-1);
    assert.equal(added.name, "Cable Kickback");
    assert.equal(added.rest_success_sec, 75);
    const duplicate = await request(`/routines/${routine.id}/exercises`, "POST", {
      ...config,
      exercise_id: added.exercise_id,
    });
    assertValidation(duplicate, "exercise_id");
    const catalogEntry = (await bootstrap()).exercises.find(
      (item) => item.name === "Cable Kickback",
    );
    assert.equal(catalogEntry.description, "Hüfte strecken.");
  });

  test("unknown Host headers are refused and pages are protected by CSP and anti-framing", async () => {
    const { request: httpRequest } = await import("node:http");
    const status = await new Promise((resolve, reject) => {
      const req = httpRequest(
        `${baseUrl}/api/bootstrap`,
        { headers: { Host: `rebind.attacker.example:${server.address().port}` } },
        (res) => {
          res.resume();
          resolve(res.statusCode);
        },
      );
      req.on("error", reject);
      req.end();
    });
    assert.equal(status, 421);
    const response = await fetch(`${baseUrl}/api/health`);
    assert.match(response.headers.get("content-security-policy"), /frame-ancestors 'none'/);
    assert.equal(response.headers.get("x-frame-options"), "DENY");
  });

  test("writes from the app reach validation, foreign browser origins are refused", async () => {
    const write = (origin) => fetch(`${baseUrl}/api/exercises`, {
      method: "POST",
      headers: { Origin: origin, "Content-Type": "application/json" },
      body: "{}",
    });
    assert.equal((await write(baseUrl)).status, 400);
    for (const origin of ["null", "https://example.org", "http://127.0.0.1:1"]) {
      assert.equal((await write(origin)).status, 403);
    }
  });

  test("same-origin browser writes work through the Vite development proxy", async () => {
    const { createServer } = await import("vite");
    const { default: config } = await import("../vite.config.js");
    const proxy = { ...config.server.proxy["/api"], target: baseUrl };
    const dev = await createServer({
      configFile: false,
      server: { host: "127.0.0.1", port: 0, proxy: { "/api": proxy }, watch: null, hmr: false },
      optimizeDeps: { noDiscovery: true },
    });
    try {
      await dev.listen();
      const origin = `http://127.0.0.1:${dev.httpServer.address().port}`;
      const result = await fetch(`${origin}/api/exercises`, {
        method: "POST",
        headers: { Origin: origin, "Content-Type": "application/json" },
        body: JSON.stringify({ name: "Proxy Curl", muscle_group: "Arms", equipment: "dumbbell" }),
      });
      assert.equal(result.status, 201);
      assert.equal((await result.json()).name, "Proxy Curl");
    } finally {
      await dev.close();
    }
  });

  test("private API data is not cached and incomplete and oversized JSON get safe errors", async () => {
    const response = await fetch(`${baseUrl}/api/bootstrap`);
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.equal(response.headers.get("x-content-type-options"), "nosniff");
    assert.equal(response.headers.get("x-powered-by"), null);
    for (const [body, status] of [["{", 400], [JSON.stringify({ notes: "x".repeat(256 * 1024) }), 413]]) {
      const result = await fetch(`${baseUrl}/api/workouts/complete`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body,
      });
      assert.equal(result.status, status);
      assert.deepEqual(Object.keys(await result.json()), ["errors"]);
    }
  });

  test("direct links to app pages return the SPA document", async (t) => {
    // In der CI laufen die Tests vor dem Build. Ohne dist gibt es nichts auszuliefern.
    if (!existsSync(new URL("../dist/index.html", import.meta.url))) return t.skip("kein Build vorhanden");
    for (const path of ["/history", "/analytics", "/routines?tab=exercises"]) {
      const response = await fetch(baseUrl + path);
      assert.equal(response.status, 200, path);
      assert.match(response.headers.get("content-type"), /text\/html/);
      assert.match(await response.text(), /<title>Gainmaster<\/title>/);
    }
  });

  test("missing build assets never return the SPA document", async () => {
    for (const path of ["/assets/old-build.js", "/models/old-model.webp"]) {
      assert.equal((await fetch(baseUrl + path)).status, 404);
    }
  });

  test("oversized markup is rejected quickly and harmless angle brackets survive", async () => {
    const started = Date.now();
    const flood = await request("/exercises", "POST", {
      name: "Flood Test",
      muscle_group: "Arms",
      equipment: "dumbbell",
      description: "<".repeat(200_000),
    });
    assertValidation(flood, "description");
    assert.ok(Date.now() - started < 1000, "Sanitizing must not block the server.");
    const kept = await request("/exercises", "POST", {
      name: "Angle Curl",
      muscle_group: "Arms",
      equipment: "dumbbell",
      description: "Last a < b und c > d <b>fett</b>",
    });
    assert.equal(kept.status, 201, JSON.stringify(kept.data));
    assert.equal(kept.data.description, "Last a < b und c > d fett");
  });

  test("exercise names are unique regardless of umlaut case and bar weights use 0.25 kg steps", async () => {
    const first = await request("/exercises", "POST", { name: "Ärmel Curl", muscle_group: "Arms", equipment: "dumbbell" });
    assert.equal(first.status, 201, JSON.stringify(first.data));
    assertValidation(
      await request("/exercises", "POST", { name: "ärmel curl", muscle_group: "Arms", equipment: "dumbbell" }),
      "name",
    );
    assertValidation(
      await request("/exercises", "POST", { name: "Trap Bar Lift", muscle_group: "Legs", equipment: "barbell", bar_weight: 12.3 }),
      "bar_weight",
    );
  });

  test("a non-object custom exercise is a validation error, not a server error", async () => {
    const routine = activeProgram(await bootstrap()).routines[0];
    for (const exercise of [null, [], "Bizeps"]) {
      const response = await request(`/routines/${routine.id}/exercises`, "POST", { exercise });
      assert.equal(response.status, 400, JSON.stringify(response.data));
    }
  });

  test("validation messages name the field and its unit", async () => {
    const program = activeProgram(await bootstrap());
    const response = await request("/routines", "POST", {
      program_id: program.id,
      name: "Zu viele Sätze",
      exercises: [{ exercise_id: 1, target_sets: 16, current_weight: 600 }],
    });
    assert.equal(response.status, 400);
    assert.match(response.data.errors["exercises.0.target_sets"], /^Die Satzanzahl muss zwischen 1 und 15 liegen\.$/);
    assert.match(response.data.errors["exercises.0.current_weight"], /Arbeitsgewicht .*500 kg/);
  });

  test("a conflicting retry returns the stored workout so the client can finish the session", async () => {
    const routine = await configureRoutine({ progression_type: "none" });
    const payload = workoutPayload(routine, { request_id: "integration-conflict-saved-01" });
    const first = await complete(payload);
    const conflict = await request("/workouts/complete", "POST", { ...payload, notes: "Später geändert" });
    assert.equal(conflict.status, 409);
    assert.equal(conflict.data.saved.workout.id, first.workout.id);
  });

  test("a new routine shares its linear working weight with sibling routines", async () => {
    const program = activeProgram(await bootstrap());
    const squatConfig = (data) =>
      activeProgram(data).routines[1].exercises.find((exercise) => exercise.exercise_id === 1);
    assert.equal(squatConfig(await bootstrap()).progression_type, "linear");
    const created = await request("/routines", "POST", {
      program_id: program.id,
      name: "Workout C · Squat",
      exercises: [{ exercise_id: 1, target_sets: 5, target_reps_min: 5, target_reps_max: 5, progression_type: "linear", current_weight: 100 }],
    });
    assert.equal(created.status, 201, JSON.stringify(created.data));
    assert.equal(squatConfig(await bootstrap()).current_weight, 100);
  });

  test("a saved workout can still be replayed after its routine was deleted", async () => {
    const routine = activeProgram(await bootstrap()).routines.at(-1);
    const payload = workoutPayload(routine, { request_id: "integration-replay-deleted-01" });
    const first = await complete(payload);
    assert.equal(await remove(`/routines/${routine.id}`), 204);
    const replay = await request("/workouts/complete", "POST", payload);
    assert.equal(replay.status, 200, JSON.stringify(replay.data));
    assert.equal(replay.data.workout.id, first.workout.id);
  });

  test("deleting a routine before the next one keeps the same routine up next", async () => {
    const program = activeProgram(await bootstrap());
    const created = await request("/routines", "POST", {
      program_id: program.id,
      name: "Workout D · Rotation",
      exercises: [{ exercise_id: 2, target_sets: 3, target_reps_min: 5, target_reps_max: 5, progression_type: "none", current_weight: 40 }],
    });
    assert.equal(created.status, 201, JSON.stringify(created.data));
    const routines = activeProgram(await bootstrap()).routines;
    const nextIndex = routines.findIndex((routine) => routine.id === created.data.id);
    database.prepare("UPDATE programs SET next_routine_index = ? WHERE id = ?").run(nextIndex, program.id);
    assert.equal(await remove(`/routines/${routines[0].id}`), 204);
    const after = activeProgram(await bootstrap());
    assert.equal(after.routines[after.next_routine_index].id, created.data.id);
  });

  test("the knowledge library exposes sourced articles without requiring answers", async () => {
    const { status, data } = await request("/knowledge/library");
    assert.equal(status, 200);
    assert.equal(data.length, 40);
    assert.equal(new Set(data.map(item => item.topic)).size, 5);
    assert.equal(data.filter(item => item.exercise_id).length, 8);
    for (const item of data) {
      assert.ok(item.question && item.explanation && item.source && item.source_type);
      assert.equal(item.correct_index, undefined);
      assert.equal(item.options_json, undefined);
    }
  });

  test("knowledge cards are seeded with a demo learning state and summarized in bootstrap", async () => {
    const { knowledge } = await bootstrap();
    assert.equal(knowledge.total, 40);
    assert.equal(knowledge.topics.length, 5);
    assert.ok(knowledge.mastered + knowledge.learning > 0, "The demo answers should show progress.");
    assert.equal(knowledge.mastered + knowledge.learning + knowledge.new, knowledge.total);
  });

  test("the next card never reveals its answer and rest cards need a running training", async () => {
    const next = await request("/knowledge/next?context=rest&workout_request_id=knowledge-test-training-1");
    assert.equal(next.status, 200, JSON.stringify(next.data));
    assert.ok(next.data.card.id);
    assert.equal(next.data.card.options.length, 3);
    for (const hidden of ["correct_index", "explanation", "source", "options_json"])
      assert.equal(next.data.card[hidden], undefined, `${hidden} must stay on the server`);
    assertValidation(await request("/knowledge/next?context=rest"), "workout_request_id");
    assertValidation(await request("/knowledge/next?context=gym&workout_request_id=knowledge-test-training-1"), "context");
    assertValidation(await request("/knowledge/next?context=library&exclude=1;2"), "exclude");
  });

  test("answers are graded on the server, replay safely and are capped per training", async () => {
    const training = "knowledge-test-training-2";
    const answerFor = async (index) => {
      const next = await request(`/knowledge/next?context=rest&workout_request_id=${training}`);
      return next.data.card;
    };
    const first = await answerFor(0);
    const body = { choice: 0, context: "rest", workout_request_id: training, request_id: "knowledge-answer-0001" };
    const answered = await request(`/knowledge/cards/${first.id}/answers`, "POST", body);
    assert.equal(answered.status, 201, JSON.stringify(answered.data));
    assert.equal(typeof answered.data.correct, "boolean");
    assert.ok(answered.data.explanation.length >= 20);
    assert.ok(answered.data.box_after >= 1 && answered.data.box_after <= 5);
    assert.equal(answered.data.summary.total, 40);
    const replay = await request(`/knowledge/cards/${first.id}/answers`, "POST", body);
    assert.equal(replay.status, 200);
    assert.deepEqual(replay.data, answered.data);
    assert.equal((await request(`/knowledge/cards/${first.id}/answers`, "POST", { ...body, choice: 1 })).status, 409);
    assert.equal(
      (await request(`/knowledge/cards/${first.id}/answers`, "POST", { ...body, request_id: "knowledge-answer-0002" })).status,
      409,
      "A card counts only once per training.",
    );
    for (let index = 1; index < 5; index += 1) {
      const next = await answerFor(index);
      const result = await request(`/knowledge/cards/${next.id}/answers`, "POST", { ...body, request_id: `knowledge-answer-1${index}00` });
      assert.equal(result.status, 201, JSON.stringify(result.data));
    }
    const done = await request(`/knowledge/next?context=rest&workout_request_id=${training}`);
    assert.equal(done.data.card, null);
    assert.equal(done.data.remaining_in_training, 0);
    const library = (await request("/knowledge/next?context=library")).data.card;
    assert.equal(
      (await request(`/knowledge/cards/${library.id}/answers`, "POST", { ...body, request_id: "knowledge-answer-9999" })).status,
      409,
      "A sixth card in one training is not graded.",
    );
  });

  test("invalid answers are rejected with field errors", async () => {
    const card = (await request("/knowledge/next?context=library")).data.card;
    const valid = { choice: 0, context: "library", request_id: "knowledge-answer-invalid-1" };
    assertValidation(await request(`/knowledge/cards/${card.id}/answers`, "POST", { ...valid, choice: 3 }), "choice");
    assertValidation(await request(`/knowledge/cards/${card.id}/answers`, "POST", { ...valid, choice: "1" }), "choice");
    assertValidation(await request(`/knowledge/cards/${card.id}/answers`, "POST", { ...valid, context: "rest" }), "workout_request_id");
    assertValidation(await request(`/knowledge/cards/${card.id}/answers`, "POST", { ...valid, request_id: "x" }), "request_id");
    assertValidation(await request(`/knowledge/cards/${card.id}/answers`, "POST", { ...valid, exercise_id: 9999 }), "exercise_id");
    assert.equal((await request("/knowledge/cards/99999/answers", "POST", valid)).status, 404);
  });
});
