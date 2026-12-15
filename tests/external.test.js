/**
 * @fileoverview Prüft Live-Antwortformate und Ausfälle der externen Dienste.
 * Nur der HTTP-Verkehr zur lokalen Express-Instanz verlässt die Testfunktionen.
 */

import assert from "node:assert/strict";
import { once } from "node:events";
import { after, test } from "node:test";

process.env.GAINMASTER_DB_PATH = ":memory:";
process.env.OPENAI_API_KEY = "lokaler-test";
process.env.OPENAI_MODEL = "";
const { app } = await import("../server/index.js");
const { db } = await import("../server/db.js");
const {
  generateRuleProgram, mapWgerExercise, offlineSearch, validateAIProgram, validateProgramDraft,
} = await import("../server/external.js");

const server = app.listen(0, "127.0.0.1");
await once(server, "listening");
const base = `http://127.0.0.1:${server.address().port}/api`;
const localFetch = globalThis.fetch;
after(() => {
  server.close();
  db.close();
});

const input = { prompt: "Zwei Krafttage", daysPerWeek: 2, goal: "strength", equipment: "barbell" };

function program() {
  const exercises = ["Squat", "Bench Press", "Deadlift"].map((name) => ({
    name, target_sets: 3, target_reps_min: 5, target_reps_max: 5,
  }));
  return {
    name: "Kraftplan",
    description: "Mit Pausentag",
    routines: ["Tag A", "Tag B"].map((name) => ({ name, exercises: structuredClone(exercises) })),
  };
}

function answer(text) {
  return {
    status: "completed",
    output: [
      { type: "reasoning" },
      { type: "message", content: [{ type: "output_text", text }] },
    ],
  };
}

async function generate() {
  const response = await localFetch(base + "/ai/generate-routine", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  assert.equal(response.status, 200);
  return response.json();
}

test("OpenAI erhält nur passende Übungen und liefert einen speicherbaren Entwurf", async (t) => {
  const service = t.mock.method(globalThis, "fetch", async () =>
    Response.json(answer(JSON.stringify(program()))));
  const result = await generate();
  assert.equal(result.source, "openai");
  assert.equal(result.fallback, false);
  assert.deepEqual(validateProgramDraft(result.draft).errors, {});
  assert.equal(service.mock.callCount(), 1);
  const [url, options] = service.mock.calls[0].arguments;
  assert.equal(url, "https://api.openai.com/v1/responses");
  const body = JSON.parse(options.body);
  assert.equal(body.store, false);
  assert.equal(body.text.format.strict, true);
  assert.equal(body.text.format.schema.properties.routines.minItems, 2);
  assert.equal(body.text.format.schema.properties.routines.maxItems, 2);
  const preferences = JSON.parse(body.input[1].content);
  assert.equal(preferences.prompt, input.prompt);
  assert.ok(preferences.catalog.every((e) => ["barbell", "bodyweight"].includes(e.equipment)));
  assert.equal(JSON.stringify(result).includes(process.env.OPENAI_API_KEY), false);
});

for (const [reason, reply] of [
  ["Zeitüberschreitung", () => Promise.reject(new Error("Timeout"))],
  ["Limit erreicht", () => new Response(null, { status: 429 })],
  ["unvollständige Ausgabe", () => Response.json({ status: "incomplete" })],
  ["leere Ausgabe", () => Response.json(answer(""))],
  ["kein JSON", () => Response.json(answer("Ungültig"))],
  ["ungültiger Planname", () => Response.json(answer(JSON.stringify({ ...program(), name: "(Plan)" })))],
  ["unbekanntes Format", () => Response.json(answer("{}"))],
]) {
  test("Lokaler Plan bei OpenAI-Fehler – " + reason, async (t) => {
    const service = t.mock.method(globalThis, "fetch", reply);
    const result = await generate();
    assert.equal(service.mock.callCount(), 1);
    assert.equal(result.source, "rules");
    assert.equal(result.fallback, true);
    assert.equal(result.draft.routines.length, 2);
    assert.deepEqual(validateProgramDraft(result.draft).errors, {});
  });
}

test("Wiederholungsbereiche und feste Ziele erhalten die passende Progression", () => {
  const value = program();
  value.routines[0].exercises[0].target_reps_max = 8;
  const strength = validateAIProgram(value, input);
  assert.equal(strength.routines[0].exercises[0].progression_type, "double");
  const muscle = validateAIProgram(value, { ...input, goal: "muscle" });
  assert.equal(muscle.routines[1].exercises[0].progression_type, "linear");
});

test("Die Planprüfung lehnt falsche Geräte, doppelte Übungen und ungültige Vorgaben ab", () => {
  for (const change of [
    { name: "Incline Dumbbell Press" }, { name: "Deadlift" },
    { target_sets: 6 }, { target_reps_min: 2 }, { target_reps_max: 4 },
  ]) {
    const value = program();
    Object.assign(value.routines[0].exercises[0], change);
    assert.throws(() => validateAIProgram(value, input), /Invalid exercise|Invalid prescription/);
  }
  const short = program();
  short.routines[0].exercises.pop();
  assert.throws(() => validateAIProgram(short, input), /Invalid routine/);
  assert.throws(() => validateAIProgram({ ...program(), name: "" }, input), /Invalid program/);
});

test("Der lokale Generator erzeugt für alle Tageszahlen speicherbare Programme", () => {
  for (const daysPerWeek of [2, 3, 4, 5, 6]) {
    for (const equipment of ["bodyweight", "barbell", "dumbbell", "all"]) {
      for (const prompt of ["Oberkörper", "Unterkörper", "Push Pull Legs", "Einsteiger", "Ganzkörper"]) {
        const draft = generateRuleProgram({ ...input, daysPerWeek, equipment, prompt });
        assert.equal(draft.routines.length, daysPerWeek);
        assert.deepEqual(validateProgramDraft(draft).errors, {});
      }
    }
  }
});

test("Wger erkennt übersetzte Kategorien und Geräte auch bei lückenhaften Daten", () => {
  for (const [name, category, equipment, group, device] of [
    ["Bankdrücken", "Brust", 1, "Chest", "barbell"],
    ["Rudern", "Rücken", "Seilzug", "Back", "cable"],
    ["Beinpresse", "Beine", "Maschine", "Legs", "machine"],
    ["Seitheben", "Schulter", 3, "Shoulders", "dumbbell"],
    ["Curls", "Arme", "Kurzhantel", "Arms", "dumbbell"],
    ["Plank", "Bauch", 7, "Core", "bodyweight"],
    ["Squat", null, null, "Legs", "barbell"],
    ["Bench Press", null, null, "Chest", "barbell"],
    ["Lat Pulldown", null, null, "Back", "machine"],
    ["Overhead Press", null, null, "Shoulders", "barbell"],
    ["Dumbbell Curl", null, null, "Arms", "dumbbell"],
    ["Cable Crunch", null, null, "Core", "cable"],
  ]) {
    const mapped = mapWgerExercise({ name, category, equipment });
    assert.equal(mapped.muscle_group, group, name);
    assert.equal(mapped.equipment, device, name);
  }
  assert.equal(mapWgerExercise({ name: "x" }), null);
  assert.ok(offlineSearch("Kniebeuge").some((exercise) => exercise.name === "Squat"));
});

test("Wger überspringt beschädigte Treffer und behält gültige Übungen", async (t) => {
  t.mock.method(globalThis, "fetch", () => Response.json({
    results: [
      null, {}, { name: 123 }, { translations: {} },
      { translations: [null, { language: 2, name: "Bench Press" }] },
    ],
  }));
  const result = await (await localFetch(base + "/external/wger?query=bench")).json();
  assert.equal(result.source, "wger");
  assert.deepEqual(result.exercises.map((item) => item.name), ["Bench Press"]);
});

test("Ein fehlerhaftes Wger-Format ergibt den gekennzeichneten Offline-Katalog", async (t) => {
  t.mock.method(globalThis, "fetch", () => Response.json({ results: "unbekannt" }));
  const result = await (await localFetch(base + "/external/wger?query=Kniebeuge")).json();
  assert.equal(result.source, "fallback");
  assert.equal(result.fallback, true);
  assert.ok(result.exercises.length);
});

test("Leere Suchergebnisse bleiben von ungültigen Wger-Daten unterscheidbar", async (t) => {
  const mock = t.mock.method(globalThis, "fetch", () => Response.json({ results: [] }));
  const search = async () => (await localFetch(base + "/external/wger?query=squat")).json();
  assert.deepEqual(await search(), { exercises: [], source: "wger", fallback: false });
  mock.mock.mockImplementation(() => Response.json({ results: [null, { name: "" }] }));
  assert.equal((await search()).source, "fallback");
});

test("Eine zu lange Wger-Anfrage wird vor dem Netzwerkaufruf zurückgewiesen", async (t) => {
  const service = t.mock.method(globalThis, "fetch", () => Response.json({ results: [] }));
  const response = await localFetch(base + "/external/wger?query=" + "a".repeat(101));
  assert.equal(response.status, 400);
  assert.equal(service.mock.callCount(), 0);
});
