import test from "node:test";
import assert from "node:assert/strict";
import { settingsSchema, command, batchSchema, validBatch } from "../src/lib/flashcards/schema.ts";

const settings = { count: 10, kind: "mixed", difficulty: "mixed", focus: "entire", topic: "" };
const cards = Array.from({ length: 10 }, (_, i) => ({
  front: "Prompt " + i,
  back: "Answer " + i,
  difficulty: ["easy", "medium", "hard"][i % 3],
  kind: i % 2 ? "question" : "concept",
  topic: "Physics",
  passage: 1,
  quote: "Private passage",
}));

test("validate flashcard settings, distinct prompts across batches and concise answers", () => {
  for (const count of [10, 20, 30, 50])
    assert.ok(settingsSchema.safeParse({ ...settings, count }).success);
  for (const patch of [
    { count: 9 },
    { topic: "override" },
    { focus: "topic" },
    { difficulty: "unknown" },
    { kind: "other" },
  ])
    assert.equal(settingsSchema.safeParse({ ...settings, ...patch }).success, false);
  assert.ok(batchSchema.safeParse({ cards }).success);
  assert.ok(validBatch(cards, settings, [], 10));
  assert.equal(validBatch(cards, settings, [" PROMPT    0?"], 10), false);
  assert.equal(validBatch([...cards.slice(1), cards[1]], settings, [], 10), false);
  assert.equal(validBatch(cards, { ...settings, kind: "formula" }, [], 10), false);
  assert.equal(validBatch(cards, settings, [], 20), false);
  for (const patch of [
    { front: " " },
    { back: "x".repeat(651) },
    { passage: 9 },
    { difficulty: "mixed" },
  ])
    assert.equal(batchSchema.safeParse({ cards: [{ ...cards[0], ...patch }] }).success, false);
});
test("rating commands reject arbitrary schedules and invalid grades", () => {
  const input = {
    action: "rate",
    card: crypto.randomUUID(),
    deck: crypto.randomUUID(),
    expected: 0,
    rating: "good",
  };
  assert.ok(command.safeParse(input).success);
  for (const patch of [
    { rating: "perfect" },
    { expected: -1 },
    { interval_days: 2 },
    { review_at: "2025-01-01" },
    { user_id: crypto.randomUUID() },
  ])
    assert.equal(command.safeParse({ ...input, ...patch }).success, false);
});
