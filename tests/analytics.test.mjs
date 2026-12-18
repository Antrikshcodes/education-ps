import test from "node:test";
import assert from "node:assert/strict";
import { activity } from "../src/lib/analytics/activity.ts";
import { quizzes } from "../src/lib/analytics/quizzes.ts";
import { mastery, topics } from "../src/lib/analytics/mastery.ts";
import { cardSummary } from "../src/lib/analytics/cards.ts";
import { insights } from "../src/lib/analytics/insights.ts";
import { periodSchema } from "../src/lib/analytics/schema.ts";

const base = {
  day: "2026-12-14",
  ms: 0,
  sessions: 0,
  quizzes: 0,
  points: 0,
  low: null,
  high: null,
  reviews: 0,
  finished: 0,
  planned: 0,
  completed_minutes: 0,
  completed: 0,
  pending: 0,
};
const empty = {
  start: "2026-12-12",
  today: "2026-12-18",
  days: [],
  performance: [],
  topics: [],
  decks: [],
};
const evidence = {
  name: "Lists",
  source: "Python",
  tasks: 0,
  planned: 0,
  tracked: 0,
  questions: 0,
  correct: 0,
  cards: 0,
  recalled: 0,
};
const summary = (s) => ({
  activity: activity(s),
  quizzes: quizzes(s),
  topics: topics(s.topics),
  cards: cardSummary(s.decks),
});
test("no invented scores, goals, consistency or insights for empty periods", () => {
  const metrics = summary(empty);
  assert.equal(metrics.activity.consistency, null);
  assert.equal(metrics.activity.today.goal, null);
  assert.equal(metrics.quizzes.average, null);
  assert.equal(metrics.quizzes.low, null);
  assert.deepEqual(insights(metrics), []);
  for (const range of ["", "0", "1", "365", "all-time", ["7", "30"]])
    assert.equal(periodSchema.safeParse(range).success, false);
});
test("study days count once and scheduled minutes remain separate from actual time", () => {
  const s = {
    ...empty,
    days: [
      { ...base, day: "2026-12-13", reviews: 2 },
      {
        ...base,
        ms: 1800000,
        sessions: 2,
        quizzes: 1,
        finished: 1,
        planned: 40,
        completed_minutes: 40,
        completed: 1,
      },
      { ...base, day: "2026-12-15", planned: 10, pending: 1 },
      {
        ...base,
        day: empty.today,
        finished: 1,
        planned: 50,
        completed_minutes: 25,
        completed: 1,
        pending: 1,
      },
    ],
  };
  const a = activity(s);
  assert.equal(a.range.active, 3);
  assert.equal(a.consistency, 43);
  assert.equal(a.range.sessions, 2);
  assert.equal(a.range.ms, 1800000);
  assert.equal(a.weekdays[0].ms, 1800000);
  assert.equal(a.week.planned, 100);
  assert.equal(a.week.goal, 65);
  assert.equal(a.today.goal, 50);
  assert.equal(a.range.pending, 2);
  assert.equal(activity({ ...s, start: null }).span, 6);
});
test("quiz averages weight attempts, keep zero scores and compare first and last quiz days", () => {
  const s = {
    ...empty,
    days: [
      { ...base, quizzes: 2, points: 60, low: 0, high: 60 },
      { ...base, day: empty.today, quizzes: 1, points: 90, low: 90, high: 90 },
    ],
    performance: [
      {
        day: base.day,
        document_id: "a",
        title: "Syntax",
        subject: "Python",
        attempts: 2,
        points: 60,
      },
      {
        day: empty.today,
        document_id: "b",
        title: "Loops",
        subject: "python",
        attempts: 1,
        points: 90,
      },
    ],
  };
  const q = quizzes(s);
  assert.deepEqual([q.count, q.average, q.low, q.high, q.change], [3, 50, 0, 90, 60]);
  assert.equal(q.documents.length, 2);
  assert.equal(q.documents[0].change, null);
  assert.equal(q.subjects[0].change, 60);
  assert.match(insights(summary(s))[0], /60 percentage points higher/);
});
test("completion and self-reported progress cannot establish mastery without scored evidence", () => {
  for (const [patch, level] of [
    [{ planned: 2 }, "Not started"],
    [{ planned: 1, started: true }, "Insufficient data"],
    [{ tasks: 6 }, "Insufficient data"],
    [{ tracked: 1, mastery_score: 100 }, "Insufficient data"],
    [{ cards: 4, recalled: 4 }, "Insufficient data"],
    [{ questions: 10, correct: 7 }, "Strong"],
    [{ questions: 15, correct: 12, cards: 5, recalled: 5 }, "Mastered"],
    [{ questions: 5, correct: 2 }, "Needs revision"],
  ])
    assert.equal(mastery({ ...evidence, ...patch }).level, level);
  const result = summary({ ...empty, topics: [{ ...evidence, questions: 5, correct: 2 }] });
  assert.equal(result.topics.weak, 1);
  assert.match(insights(result)[0], /2 successful responses out of 5/);
});
test("flashcard workload excludes future cards from the due queue", () => {
  const d = { total: 8, mastered: 2, reviewed: 3, due: 2, later: 1, upcoming: 4 };
  assert.deepEqual(cardSummary([d, d]), {
    total: 16,
    mastered: 4,
    reviewed: 6,
    due: 4,
    later: 2,
    upcoming: 8,
  });
});
