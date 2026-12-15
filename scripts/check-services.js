/**
 * @fileoverview Prüft die externen Dienste über dieselben Routen wie die
 * Oberfläche. Der Test verwendet nur Beispieldaten und eine eigene Datenbank.
 * Ein kostenpflichtiger OpenAI-Aufruf erfordert das Argument --openai.
 */

import "dotenv/config";
import assert from "node:assert/strict";
import { once } from "node:events";

const useOpenAI = process.argv.includes("--openai");
if (useOpenAI && !process.env.OPENAI_API_KEY?.trim()) {
  throw new Error("Für den OpenAI-Livetest fehlt OPENAI_API_KEY.");
}
if (!useOpenAI) process.env.OPENAI_API_KEY = "";
process.env.GAINMASTER_DB_PATH = ":memory:";

const { app } = await import("../server/index.js");
const { db } = await import("../server/db.js");
const { validateProgramDraft } = await import("../server/external.js");

/** Prüft, dass die Live-Suche tatsächlich Daten von Wger zurückgibt. */
async function checkWger(base) {
  const response = await fetch(base + "/external/wger?query=squat");
  assert.equal(response.status, 200);
  const data = await response.json();
  assert.equal(data.source, "wger", "Wger-Livesuche fehlgeschlagen. Die App nutzt den Offline-Katalog.");
  assert.ok(data.exercises.some((item) => /squat/i.test(item.name)), "Kein passender Treffer.");
  console.log(`Wger lieferte ${data.exercises.length} Treffer für „squat“.`);
}

/** Prüft die Herkunft und Speicherfähigkeit des Entwurfs ohne Schreibzugriff. */
async function checkGenerator(base) {
  const response = await fetch(base + "/ai/generate-routine", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      prompt: "Zwei kurze Ganzkörpereinheiten für Anfänger",
      goal: "fullbody",
      daysPerWeek: 2,
      equipment: "all",
    }),
  });
  assert.equal(response.status, 200);
  const data = await response.json();
  assert.equal(data.source, useOpenAI ? "openai" : "rules", data.message);
  assert.equal(data.draft.routines.length, 2);
  assert.deepEqual(validateProgramDraft(data.draft).errors, {});
  console.log(useOpenAI ? "OpenAI lieferte einen gültigen Plan." : "Lokaler Plan gültig. OpenAI-Livetest ausgelassen.");
}

const server = app.listen(0, "127.0.0.1");
try {
  await once(server, "listening");
  const base = `http://127.0.0.1:${server.address().port}/api`;
  const results = await Promise.allSettled([checkWger(base), checkGenerator(base)]);
  for (const result of results) {
    if (result.status === "rejected") {
      console.error(result.reason.message);
      process.exitCode = 1;
    }
  }
} finally {
  server.close();
  db.close();
}
