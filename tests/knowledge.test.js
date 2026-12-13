/**
 * @fileoverview Prüft die Stufen, Fälligkeiten und Auswahl der Quizkarten zu
 * vorgegebenen Zeitpunkten.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { applyAnswer, dueAt, nextBox, pickCard, summarizeKnowledge } from "../server/knowledge.js";

const now = Date.parse("2026-12-11T10:00:00.000Z");
const card = (id, extra = {}) => ({ id, topic: "progression", exercise_id: null, muscle_group: null, trigger: "any", ...extra });

test("a correct answer moves a card up one box, a wrong one sends it back to box 1", () => {
  assert.equal(nextBox(null, true), 2);
  assert.equal(nextBox(4, true), 5);
  assert.equal(nextBox(5, true), 5);
  assert.equal(nextBox(4, false), 1);
  assert.equal(nextBox(null, false), 1);
});

test("the review interval grows with the box: 1, 2, 4, 8 and 16 days", () => {
  const answered = "2026-12-11T10:00:00.000Z";
  assert.deepEqual([1, 2, 3, 4, 5].map((box) => (Date.parse(dueAt(answered, box)) - now) / 86400000), [1, 2, 4, 8, 16]);
  const progress = applyAnswer({ box: 2, correct_count: 1, wrong_count: 0 }, true, answered);
  assert.deepEqual([progress.box, progress.correct_count, progress.wrong_count, progress.last_correct], [3, 2, 0, 1]);
});

test("card choice prefers the trained exercise, then fail cards after a miss, and skips cards not yet due", () => {
  const cards = [card(1), card(2, { exercise_id: 7 }), card(3, { trigger: "fail" }), card(4)];
  const progress = new Map([[4, { box: 3, due_at: "2026-12-20T00:00:00.000Z" }]]);
  assert.equal(pickCard(cards, progress, { exerciseId: 7, now }).id, 2);
  assert.equal(pickCard(cards, progress, { context: "rest_fail", now }).id, 3);
  assert.equal(pickCard(cards, progress, { exclude: [1, 2, 3], now }), null);
});

test("the summary counts mastered, learning, new and due cards per topic", () => {
  const cards = [card(1), card(2), card(3, { topic: "recovery" })];
  const progress = new Map([
    [1, { box: 5, due_at: "2026-12-30T00:00:00.000Z" }],
    [2, { box: 2, due_at: "2026-12-01T00:00:00.000Z" }],
  ]);
  const summary = summarizeKnowledge(cards, progress, [{ is_correct: 1 }, { is_correct: 0 }], now);
  assert.deepEqual([summary.total, summary.mastered, summary.learning, summary.new, summary.due], [3, 1, 1, 1, 2]);
  assert.deepEqual(summary.accuracy_30d, { answered: 2, correct: 1 });
  assert.deepEqual(summary.topics.find((topic) => topic.topic === "recovery"), { topic: "recovery", total: 1, mastered: 0, learning: 0, new: 1 });
});
