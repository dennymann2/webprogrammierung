/**
 * @fileoverview Prüft die Hantel der Startseite ohne GPU. Nur die
 * Zeichenfläche für Text und Spiegelungen wird im Test ersetzt.
 */

import assert from "node:assert/strict";
import test from "node:test";
import { Scene, SRGBColorSpace } from "three";
import { barbell } from "../src/models/barbell.js";

function drawingSurface(t) {
  const context = {
    createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
    createLinearGradient: () => ({ addColorStop: t.mock.fn() }),
    putImageData: t.mock.fn(),
    translate: t.mock.fn(),
    save: t.mock.fn(),
    rotate: t.mock.fn(),
    fillText: t.mock.fn(),
    fillRect: t.mock.fn(),
    restore: t.mock.fn(),
  };
  return {
    getContext(type) {
      assert.equal(type, "2d");
      return context;
    },
  };
}

test("Die Hantel lässt sich drehen und ohne neue Geometrien oder Texturen zurücksetzen", (t) => {
  const createElement = t.mock.fn((tag) => {
    assert.equal(tag, "canvas");
    return drawingSurface(t);
  });
  const previous = globalThis.document;
  globalThis.document = { createElement };
  t.after(() => {
    if (previous === undefined) delete globalThis.document;
    else globalThis.document = previous;
  });

  const scene = new Scene();
  const rotate = barbell(scene);
  const [group] = scene.children;
  const meshes = group.children.map((mesh) => mesh.id);
  const label = group.children.find((mesh) => mesh.material.map).material.map;
  assert.equal(label.colorSpace, SRGBColorSpace);
  const text = label.image.getContext("2d").fillText.mock.calls
    .filter((call) => call.arguments[1] === 0)
    .map((call) => call.arguments[0]).join("");
  assert.equal(text, "GAINMASTER20 KGGAINMASTER20 KG");

  const start = rotate(0, 0).clone();
  const turned = rotate(0.5, 0.2);
  assert.notEqual(turned.x, start.x);
  assert.notEqual(turned.y, start.y);
  assert.equal(turned.z, start.z);
  assert.ok(rotate(0, 0).equals(start));
  assert.deepEqual(group.children.map((mesh) => mesh.id), meshes);
  assert.equal(createElement.mock.callCount(), 2);
});
