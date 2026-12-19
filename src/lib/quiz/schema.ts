import { z } from "zod";

const line = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .refine((v) => !v.includes("\0"));
const difficulty = z.enum(["easy", "medium", "hard"]);
export const settingsSchema = z
  .strictObject({
    count: z.union([z.literal(5), z.literal(10), z.literal(15), z.literal(20)]),
    difficulty: difficulty.or(z.literal("mixed")),
    type: z.enum(["mcq", "boolean", "mixed"]),
    focus: z.enum(["entire", "important", "exam", "topic"]),
    topic: z
      .string()
      .trim()
      .max(100)
      .regex(/^[^\p{Cc}]*$/u),
    feedback: z.boolean(),
    shuffleQuestions: z.boolean(),
    shuffleOptions: z.boolean(),
  })
  .refine((s) => (s.focus === "topic" ? s.topic.length >= 2 : s.topic === ""));

const choice = z.union([z.int().min(0).max(3), z.boolean()]);
export const selections = z.array(choice.nullable()).min(5).max(20);
const attempt = { id: z.uuid(), revision: z.int().nonnegative() };
export const command = z.discriminatedUnion("action", [
  z.strictObject({
    action: z.literal("generate"),
    adultDemo: z.literal(true),
    document: z.uuid(),
    settings: settingsSchema,
  }),
  z.strictObject({ action: z.literal("retake"), id: z.uuid() }),
  z.strictObject({ action: z.literal("save"), ...attempt, answers: selections }),
  z.strictObject({ action: z.literal("submit"), ...attempt, answers: selections }),
  z.strictObject({
    action: z.literal("check"),
    ...attempt,
    index: z.int().min(0).max(19),
    answer: choice,
  }),
]);

const question = z.strictObject({
  text: line(600),
  type: z.enum(["mcq", "boolean"]),
  difficulty,
  topic: line(100),
  options: z.array(line(240)).max(4),
  correct: choice,
  explanation: line(850),
  passage: z.int().min(1).max(8),
  quote: line(240).min(6),
});
export const generated = z.strictObject({ questions: z.array(question).max(20) });
export function quizOutput(settings: Settings) {
  const { type, difficulty: level } = settings;
  const item = question.extend({
    type: type === "mixed" ? question.shape.type : z.enum([type]),
    difficulty: level === "mixed" ? difficulty : z.enum([level]),
    correct: type === "mixed" ? choice : type === "mcq" ? choice.options[0] : choice.options[1],
    options:
      type === "mixed"
        ? question.shape.options
        : question.shape.options.length(type === "mcq" ? 4 : 0),
  });
  return z.strictObject({ questions: z.array(item).max(settings.count) });
}
export const assessment = z
  .array(question.extend({ id: z.uuid(), page: z.int().positive().nullable() }))
  .min(5)
  .max(20);
export type Settings = z.infer<typeof settingsSchema>;
export type Item = z.infer<typeof question>;
export type PrivateQuestion = z.infer<typeof assessment>[number];
export type Selections = z.infer<typeof selections>;
export type PublicQuestion = Pick<
  PrivateQuestion,
  "id" | "type" | "text" | "options" | "difficulty" | "topic"
>;
export type Feedback = Pick<PrivateQuestion, "correct" | "explanation" | "page" | "quote">;
export type Summary = {
  id: string;
  title: string;
  document_title: string;
  document_id: string;
  created_at: string;
  submitted_at: string | null;
  score: number | null;
  percentage: number | null;
  total_questions: number;
};
export type Attempt = Summary & {
  settings: Settings;
  questions: PublicQuestion[];
  answers: Selections;
  revision: number;
  feedback: (Feedback | null)[];
  evaluation: Evaluation | null;
};
export type Evaluation = {
  score: number;
  incorrect: number;
  unanswered: number;
  percentage: number;
  topics: { name: string; score: number; total: number }[];
};

const normalize = (s: string) => s.normalize("NFC").toLowerCase().replace(/\s+/gu, " ").trim();
export function validSet(items: Item[], settings: Settings) {
  if (
    items.length !== settings.count ||
    new Set(
      items.map((q) =>
        normalize(q.text)
          .replace(/[?!.]+$/u, "")
          .trim(),
      ),
    ).size !== items.length
  )
    return false;
  if (settings.type === "mixed" && new Set(items.map((q) => q.type)).size !== 2) return false;
  if (settings.difficulty === "mixed" && new Set(items.map((q) => q.difficulty)).size !== 3)
    return false;
  return items.every((q) => {
    if (settings.difficulty !== "mixed" && q.difficulty !== settings.difficulty) return false;
    if (settings.type !== "mixed" && q.type !== settings.type) return false;
    if (q.type === "boolean") return typeof q.correct === "boolean" && q.options.length === 0;
    return (
      Number.isInteger(q.correct) &&
      typeof q.correct === "number" &&
      q.correct >= 0 &&
      q.correct < 4 &&
      q.options.length === 4 &&
      new Set(q.options.map(normalize)).size === 4
    );
  });
}
