import { z } from "zod";

const count = z.int().nonnegative();
const positive = z.int().positive();
const metric = z.enum(["schedule", "minutes", "tasks", "questions", "reviews"]);
const eventTime = z.iso.datetime({ offset: true });
export const rewardCommand = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("notifications") }),
  z
    .strictObject({
      action: z.literal("goal"),
      metric,
      target: positive.max(720),
      zone: z.string().min(1).max(80),
    })
    .refine(
      ({ metric, target }) =>
        (metric !== "minutes" || target >= 5) &&
        (metric !== "tasks" || target <= 12) &&
        (metric !== "schedule" || target === 1),
    ),
]);
export const notices = z
  .array(
    z.object({
      kind: z.enum(["level", "achievement", "goal", "streak"]),
      message: z.string(),
      fresh: z.boolean(),
      at: eventTime,
    }),
  )
  .max(8);
export type Notice = z.infer<typeof notices>[number];
export const rewardSchema = z.object({
  zone: z.string(),
  chooseZone: z.boolean(),
  today: z.iso.date(),
  xp: z
    .object({ total: count, level: positive, start: count, next: positive })
    .refine((x) => x.start <= x.total && x.total < x.next),
  rates: z.object({
    session: count,
    task: count,
    quiz: count,
    high_score: count,
    deck: count,
    goal: count,
  }),
  streak: z.object({ current: count, longest: count, days: count, last: z.iso.date().nullable() }),
  goal: z.object({ metric, target: count, done: count, earned: z.boolean() }),
  achievements: z
    .array(
      z.object({
        id: z.string(),
        name: z.string(),
        description: z.string(),
        icon: z.string(),
        category: z.string(),
        metric: z.string(),
        target: positive,
        reward: count,
        progress: count,
        unlocked: eventTime.nullable(),
      }),
    )
    .min(1),
});
export type Rewards = z.infer<typeof rewardSchema>;
export type Goal = Rewards["goal"];
export type Achievement = Rewards["achievements"][number];
