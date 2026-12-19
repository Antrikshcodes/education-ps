import { z } from "zod";

const text = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .refine((value) => !value.includes("\0"));
const difficulty = z.enum(["easy", "medium", "hard"]);
const kind = z.enum(["concept", "question", "formula"]);
const title = text(100).regex(/^[^\p{Cc}]+$/u);
export const settingsSchema = z
  .strictObject({
    count: z.union([z.literal(10), z.literal(20), z.literal(30), z.literal(50)]),
    difficulty: difficulty.or(z.literal("mixed")),
    kind: kind.or(z.literal("mixed")),
    focus: z.enum(["entire", "important", "exam", "topic"]),
    topic: z
      .string()
      .trim()
      .max(100)
      .regex(/^[^\p{Cc}]*$/u),
  })
  .refine((s) => (s.focus === "topic" ? s.topic.length >= 2 : s.topic === ""));
const content = z.strictObject({
  front: text(250),
  back: text(650),
  kind,
  difficulty,
  topic: text(100),
  quote: text(240).min(6),
});
export const batchSchema = z.strictObject({
  cards: z.array(content.extend({ passage: z.int().min(1).max(8) })).max(20),
});
export function cardOutput(settings: Settings, count: number) {
  const item = batchSchema.shape.cards.element.extend({
    kind: settings.kind === "mixed" ? kind : z.enum([settings.kind]),
    difficulty: settings.difficulty === "mixed" ? difficulty : z.enum([settings.difficulty]),
  });
  return z.strictObject({ cards: z.array(item).max(count) });
}
const previewSchema = z.strictObject({
  id: z.uuid(),
  document: z.uuid(),
  settings: settingsSchema,
  cards: z
    .array(content.extend({ id: z.uuid(), page: z.int().positive().nullable() }))
    .min(10)
    .max(50),
});
const rating = z.enum(["again", "hard", "good", "easy"]);
export const command = z.discriminatedUnion("action", [
  z.strictObject({
    action: z.literal("generate"),
    adultDemo: z.literal(true),
    document: z.uuid(),
    settings: settingsSchema,
  }),
  z.strictObject({
    action: z.literal("save"),
    title,
    preview: previewSchema,
    proof: z.string().regex(/^[a-f0-9]{64}$/),
  }),
  z.strictObject({ action: z.literal("rename"), deck: z.uuid(), title }),
  z.strictObject({ action: z.literal("delete"), deck: z.uuid() }),
  z.strictObject({
    action: z.literal("rate"),
    deck: z.uuid(),
    card: z.uuid(),
    expected: z.int().min(0).max(2147483647),
    rating,
  }),
]);

export type Settings = z.infer<typeof settingsSchema>;
export type Preview = z.infer<typeof previewSchema>;
export type Rating = z.infer<typeof rating>;
export type Deck = {
  id: string;
  title: string;
  document_id: string;
  document: string;
  created_at: string;
  total: number;
  mastered: number;
  studied: number;
  due: number;
  next_review: string;
};
export type Overview = { today: number; decks: Deck[] };
export type StudyCard = {
  id: string;
  deck_id: string;
  document_id: string;
  front: string;
  back: string;
  card_type: string;
  difficulty: string;
  topic: string;
  source_page: number | null;
  source_quote: string | null;
  review_count: number;
  review_at: string;
  stage: string;
};

const normalized = (s: string) =>
  s
    .normalize("NFC")
    .trim()
    .toLowerCase()
    .replace(/\s+/gu, " ")
    .replace(/[?!.]+$/u, "")
    .trim();

export function validBatch(
  cards: z.infer<typeof content>[],
  settings: Settings,
  prior: string[],
  count: number,
) {
  const prompts = new Set(prior.map(normalized));
  if (cards.length !== count) return false;
  if (settings.difficulty === "mixed" && new Set(cards.map((c) => c.difficulty)).size !== 3)
    return false;
  if (settings.kind === "mixed" && new Set(cards.map((c) => c.kind)).size < 2) return false;
  for (const card of cards) {
    const key = normalized(card.front);
    if (!key || prompts.has(key) || key === normalized(card.back)) return false;
    if (settings.kind !== "mixed" && settings.kind !== card.kind) return false;
    if (settings.difficulty !== "mixed" && settings.difficulty !== card.difficulty) return false;
    prompts.add(key);
  }
  return true;
}
