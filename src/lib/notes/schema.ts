import { z } from "zod";

export const styleSchema = z.enum(["concise", "detailed", "exam", "beginner"]);
export type Style = z.infer<typeof styleSchema>;
export const styles = {
  concise: { label: "Concise", description: "Core ideas and definitions for a quick review" },
  detailed: { label: "Detailed", description: "In-depth explanations, examples and connections" },
  exam: { label: "Exam preparation", description: "Key facts and written practice questions" },
  beginner: {
    label: "Beginner-friendly",
    description: "Plain language and step-by-step explanations",
  },
} satisfies Record<Style, { label: string; description: string }>;

const text = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .refine((value) => !value.includes("\0"));
const points = z.array(text(1200)).max(10);
export const citation = z.strictObject({
  page: z.int().positive().max(500),
  quote: text(320).min(6),
});
export const notesSchema = z.strictObject({
  title: text(160),
  overview: text(2000),
  topics: z
    .array(
      z.strictObject({
        title: text(160),
        explanation: text(5000),
        subtopics: points,
        definitions: points,
        concepts: points,
        examples: points,
        source: citation,
      }),
    )
    .min(1)
    .max(14),
  takeaways: points.min(1),
  shortQuestions: points,
  longQuestions: points,
  gaps: points,
  revisionSummary: text(2200),
});
export type Notes = z.infer<typeof notesSchema>;
export type Version = { id: string; title: string; style: Style; created_at: string };
export type Draft = { notes: Notes; style: Style };
