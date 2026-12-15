/**
 * @fileoverview Prüft die gemeinsamen HTTP-Anfragen der Oberfläche einschließlich
 * der Fehlermeldungen, die in den Formularen angezeigt werden.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { api } from "../src/lib.js";

test("Formularwerte werden als JSON mit Abbruchsignal an die lokale API gesendet", async (t) => {
  const fetchMock = t.mock.method(globalThis, "fetch", () => Response.json({ id: 17 }));
  const { signal } = new AbortController();
  const body = { name: "Rücken", target_sets: 3 };
  const response = await api("/routines", { method: "POST", body, signal });
  assert.equal(response.id, 17);
  const [url, options] = fetchMock.mock.calls[0].arguments;
  assert.equal(url, "/api/routines");
  assert.equal(options.headers["Content-Type"], "application/json");
  assert.equal(options.method, "POST");
  assert.equal(options.signal, signal);
  assert.deepEqual(JSON.parse(options.body), body);
});

test("Formularfehler behalten Feldnamen und HTTP-Status", async (t) => {
  const errors = { name: "Der Name ist zu kurz." };
  t.mock.method(globalThis, "fetch", () => Response.json({ errors }, { status: 400 }));
  await assert.rejects(api("/exercises"), { status: 400, message: errors.name, errors });
});

test("Fehlerseiten ohne JSON liefern einen lesbaren allgemeinen Hinweis", async (t) => {
  t.mock.method(globalThis, "fetch", () => new Response("Bad Gateway", { status: 502 }));
  const general = "Die Anfrage konnte nicht verarbeitet werden.";
  await assert.rejects(api("/bootstrap"), { status: 502, message: general, errors: { general } });
});

test("Ein Speicherkonflikt enthält weiterhin das bereits gespeicherte Training", async (t) => {
  const data = { workout: { id: 27 }, message: "Training bereits gespeichert." };
  t.mock.method(globalThis, "fetch", () => Response.json(data, { status: 409 }));
  await assert.rejects(api("/workouts/complete"), { status: 409, message: data.message, data });
});
