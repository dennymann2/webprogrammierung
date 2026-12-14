/**
 * @fileoverview Prüft mit der aufgelösten Vite-Konfiguration, welche Dateien
 * der Entwicklungsserver ausliefern darf.
 */

import assert from "node:assert/strict";
import { resolve } from "node:path";
import { test } from "node:test";
import { isFileLoadingAllowed, normalizePath, resolveConfig } from "vite";

test("Vite keeps database and configuration files private and permits frontend imports", async () => {
  const config = await resolveConfig({}, "serve");
  // Vite erwartet auch unter Windows absolute Pfade mit Schrägstrichen.
  const allowed = (file) => isFileLoadingAllowed(config, normalizePath(resolve(file)));
  for (const file of [
    ".env", ".env.local", ".git/config", "test.pem", "server/gainmaster.db",
    "server/liftin.db-wal", "server/test.sqlite-shm", "server/test.sqlite3-journal",
  ]) {
    assert.equal(allowed(file), false, file);
  }
  for (const file of ["src/App.jsx", "server/progression.js"]) {
    assert.equal(allowed(file), true, file);
  }
});
