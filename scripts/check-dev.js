/**
 * @fileoverview Prüft die laufende Entwicklungsumgebung über den Vite-Port.
 * Die Startseite allein würde auch bei ausgefallenem SQLite-Backend antworten.
 */

import assert from "node:assert/strict";
import { setTimeout as wait } from "node:timers/promises";

const base = "http://127.0.0.1:5173";
const deadline = Date.now() + 45000;

// Vite und Express starten unabhängig voneinander. Kurzzeitige Verbindungsfehler
// sind während des Starts möglich. Fehler in der Antwort bleiben sichtbar.
async function fetchBootstrap() {
  try {
    const response = await fetch(base + "/api/bootstrap", {
      signal: AbortSignal.timeout(3000),
    });
    if (!response.ok) throw new Error("API-Status " + response.status);
    return response;
  } catch (error) {
    if (Date.now() >= deadline) throw error;
    await wait(500);
    return fetchBootstrap();
  }
}

const bootstrap = await fetchBootstrap();
const data = await bootstrap.json();
assert.ok(data.programs.some(program => program.is_active), "Kein aktives Programm");
assert.ok(data.exercises.length > 0, "Leerer Übungskatalog");

const page = await fetch(base, { signal: AbortSignal.timeout(5000) });
assert.equal(page.status, 200);
assert.match(await page.text(), /<title>Gainmaster<\/title>/);

// Der erste HTML-Abruf startet die Vite-Optimierung. Vor dem Beenden auch
// das übersetzte Einstiegsmodul und dessen React-Abhängigkeit abrufen.
const entry = await fetch(base + "/src/main.jsx", { signal: AbortSignal.timeout(20000) });
assert.equal(entry.status, 200);
const reactPath = /["'](\/[^"']*\/react-dom_client\.js[^"']*)["']/.exec(await entry.text());
assert.ok(reactPath, "React-Einstiegspunkt fehlt");
const react = await fetch(base + reactPath[1], { signal: AbortSignal.timeout(20000) });
assert.equal(react.status, 200);
assert.match(await react.text(), /createRoot/);
console.log("Startseite, React, API-Proxy und SQLite-Daten sind verfügbar.");
