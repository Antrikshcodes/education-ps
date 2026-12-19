import test from "node:test";
import assert from "node:assert/strict";
import { generated, quizOutput, validSet, settingsSchema, command } from "../src/lib/quiz/schema.ts";
import { evaluate, validAnswers, visibleQuestions, feedbackFor } from "../src/lib/quiz/scoring.ts";

const settings = {
  count: 5,
  type: "mixed",
  difficulty: "mixed",
  focus: "entire",
  topic: "",
  feedback: false,
  shuffleOptions: true,
  shuffleQuestions: false,
};
const questions = Array.from({ length: 5 }, (_, i) => ({
  text: "Question " + i,
  type: i % 2 ? "boolean" : "mcq",
  topic: i < 3 ? "Syntax" : "Loops",
  difficulty: ["easy", "medium", "hard"][i % 3],
  correct: i % 2 ? false : 0,
  options: i % 2 ? [] : ["First", "Second", "Third", "Fourth"],
  passage: 1,
  quote: "A private passage",
  explanation: "A private explanation",
}));
const items = questions.map((q) => ({ ...q, page: 1, id: crypto.randomUUID() }));

test("single-type quiz schemas constrain answer types and option counts", () => {
  for (const [type, sample, other] of [
    ["mcq", questions[0], questions[1]],
    ["boolean", questions[1], questions[0]],
  ]) {
    const schema = quizOutput({ ...settings, type, difficulty: sample.difficulty });
    const accepted = (item) => schema.safeParse({ questions: [item] }).success;
    assert.ok(accepted(sample));
    for (const key of ["correct", "type", "options", "difficulty"])
      assert.equal(accepted({ ...sample, [key]: other[key] }), false);
  }
});

test("quiz settings, prompts, answer keys and options are strict", () => {
  assert.ok(settingsSchema.safeParse(settings).success);
  for (const patch of [
    { count: 6 },
    { focus: "topic" },
    { type: "essay" },
    { difficulty: "other" },
    { feedback: "yes" },
    { key: "spoof" },
  ])
    assert.equal(settingsSchema.safeParse({ ...settings, ...patch }).success, false);
  assert.ok(generated.safeParse({ questions }).success);
  assert.ok(validSet(questions, settings));
  for (const change of [
    { text: "QUESTION   1?" },
    { correct: false },
    { correct: 4 },
    { options: ["A", "B", "C", " a "] },
    { options: ["A"] },
  ])
    assert.equal(
      validSet([{ ...questions[0], ...change }, ...questions.slice(1)], settings),
      false,
    );
  assert.equal(
    validSet(
      questions.map((q) => ({ ...q, correct: 0 })),
      settings,
    ),
    false,
  );
  assert.equal(
    generated.safeParse({ questions: [{ ...questions[0], correct: 4 }] }).success,
    false,
  );
  assert.equal(validSet(questions.slice(1), settings), false);
});
test("server scoring distinguishes false and zero from unanswered, and groups topics", () => {
  assert.deepEqual(evaluate(items, [0, false, 1, null, null]), {
    score: 2,
    incorrect: 1,
    unanswered: 2,
    percentage: 40,
    topics: [
      { name: "Syntax", score: 2, total: 3 },
      { name: "Loops", score: 0, total: 2 },
    ],
  });
  assert.equal(evaluate(items, [0, false, 0, false, 0]).percentage, 100);
  assert.equal(evaluate(items, Array(5).fill(null)).percentage, 0);
  for (const answers of [
    [0, 0, 1, null, null],
    [true, false, 2, 3, 1],
    [0],
    [-1, false, 0, false, 1],
    [4, false, 0, false, 1],
  ])
    assert.equal(validAnswers(items, answers), false);
  assert.equal(
    command.safeParse({
      action: "submit",
      id: crypto.randomUUID(),
      revision: 0,
      answers: [0, false, 0, false, 0],
      score: 5,
    }).success,
    false,
  );
});
test("private keys and evidence are only returned for checked or submitted questions", () => {
  const answers = [null, false, null, null, null];
  for (const q of visibleQuestions(items))
    for (const name of ["correct", "quote", "explanation", "page", "passage"])
      assert.ok(!(name in q));
  assert.equal(feedbackFor(items, answers, false, false).filter(Boolean).length, 0);
  assert.equal(feedbackFor(items, answers, false, true).filter(Boolean).length, 1);
  assert.equal(feedbackFor(items, answers, true, false).filter(Boolean).length, 5);
});

test("numeric and programming options preserve meaningful punctuation", () => {
  for (const options of [
    ["-1", "1", "2", "-2"],
    ["a.b", "a-b", "a:b", "a,b"],
  ]) {
    assert.ok(validSet([{ ...questions[0], options }, ...questions.slice(1)], settings));
  }
});
