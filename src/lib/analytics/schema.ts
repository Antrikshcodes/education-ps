import { z } from "zod";

export const periods = ["7", "30", "90", "all"] as const;
export const periodSchema = z.enum(periods).default("7");
export type Period = (typeof periods)[number];
const count = z.int().nonnegative();
const date = z.iso.date();
const score = count.max(100).nullable();
const day = z.object({
  day: date,
  ms: count,
  sessions: count,
  planned: count,
  completed_minutes: count,
  completed: count,
  pending: count,
  quizzes: count,
  points: count,
  low: score,
  high: score,
  reviews: count,
  finished: count,
});
const performance = z.object({
  document_id: z.uuid(),
  title: z.string(),
  subject: z.string().nullable(),
  day: date,
  points: count,
  attempts: count.positive(),
});
const topic = z.object({
  document_id: z.uuid().nullable(),
  source: z.string(),
  name: z.string(),
  questions: count,
  correct: count,
  cards: count,
  recalled: count,
  tasks: count,
  planned: count,
  tracked: count,
  studied: date.nullable(),
  recorded: date.nullable(),
  started: z.boolean(),
});
const deck = z.object({
  id: z.uuid(),
  title: z.string(),
  total: count,
  mastered: count,
  reviewed: count,
  due: count,
  later: count,
  upcoming: count,
});

export const snapshotSchema = z.object({
  zone: z.string(),
  today: date,
  start: date.nullable(),
  days: z.array(day),
  performance: z.array(performance),
  topics: z.array(topic),
  decks: z.array(deck),
});
export type Snapshot = z.infer<typeof snapshotSchema>;
export type Day = z.infer<typeof day>;
export type Evidence = z.infer<typeof topic>;
export type Deck = z.infer<typeof deck>;
