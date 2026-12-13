/**
 * @fileoverview Vergleicht Dateipfade und Inhalte mit einem temporären Neubau.
 * Ein zweiter Build im selben Verzeichnis könnte Altdateien vor dem Vergleich
 * entfernen.
 */

import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { build } from "vite";

/**
 * Sammelt relative Dateipfade, damit sich unterschiedliche
 * Ausgabeverzeichnisse direkt vergleichen lassen.
 * @param {string} root Wurzelverzeichnis des Builds.
 * @return {!Promise<!Set<string>>} Dateipfade einschließlich aller
 *     Unterverzeichnisse.
 */
async function files(root) {
  const entries = await readdir(root, { recursive: true, withFileTypes: true });
  return new Set(entries.filter(entry => !entry.isDirectory())
    .map(entry => relative(root, join(entry.parentPath, entry.name))));
}

const dist = join(process.cwd(), "dist");
const actual = await files(dist);
const clean = await mkdtemp(join(tmpdir(), "gainmaster-build-"));
try {
  await build({ logLevel: "error", build: { outDir: clean } });
  const expected = await files(clean);
  const errors = [];
  for (const path of actual) {
    if (!expected.has(path)) errors.push("Zusätzlich: " + path);
  }
  for (const path of expected) {
    if (!actual.has(path)) errors.push("Fehlt: " + path);
    else if (!(await readFile(join(clean, path))).equals(await readFile(join(dist, path)))) {
      errors.push("Inhalt weicht ab: " + path);
    }
  }
  if (errors.length) {
    console.error(errors.join("\n"));
    process.exitCode = 1;
  } else {
    console.log(`Alle ${expected.size} Dateien stimmen mit dem sauberen Build überein.`);
  }
} finally {
  await rm(clean, { recursive: true, force: true });
}
