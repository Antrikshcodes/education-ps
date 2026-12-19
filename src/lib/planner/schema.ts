import { z } from "zod";

export const statuses = ["pending", "in_progress", "completed", "skipped"] as const;
export const priorities = ["low", "medium", "high", "critical"] as const;
export const kinds = ["learn", "revise", "practice", "quiz", "flashcards", "study"] as const;
export const focuses = ["balanced", "concepts", "revision", "exam"] as const;
const word = (max = 100) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .regex(/^[^\p{Cc}]+$/u);
const description = z
  .string()
  .trim()
  .max(700)
  .refine((s) => !s.includes("\0"));
const date = z.iso
  .date()
  .min(10)
  .refine((s) => s >= "2000-01-01" && s <= "2100-12-31");
const clock = z.iso.time({ precision: -1 });
const duration = z.int().min(5).max(240);
const availability = z
  .strictObject({
    days: z
      .array(z.int().min(0).max(6))
      .min(1)
      .max(7)
      .refine((d) => new Set(d).size === d.length),
    start: clock,
    end: clock,
    daily: z.int().min(5).max(720),
    limit: z.int().min(1).max(12),
    length: duration,
    gap: z.int().min(0).max(90),
  })
  .refine(
    (a) =>
      a.start < a.end &&
      a.length <= a.daily &&
      Date.parse("2000-01-01T" + a.end + "Z") - Date.parse("2000-01-01T" + a.start + "Z") >=
        a.length * 60000,
    { message: "The preferred session must fit inside the study window and daily limit." },
  );
export const planSchema = z
  .strictObject({
    title: word(),
    subject: word(),
    goal: word(200),
    description,
    start_date: date,
    end_date: date,
    exam_date: date.nullable(),
    timezone: z
      .string()
      .min(1)
      .max(80)
      .refine((zone) => {
        try {
          new Intl.DateTimeFormat("en", { timeZone: zone });
          return zone === "UTC" || /^[A-Za-z_]+\/[A-Za-z0-9_+\-/]+$/.test(zone);
        } catch {
          return false;
        }
      }),
    focus: z.enum(focuses),
    availability,
    topics: z
      .array(z.strictObject({ name: word(), difficulty: z.enum(["easy", "medium", "hard"]) }))
      .min(1)
      .max(12)
      .refine((list) => new Set(list.map((t) => t.name.toLowerCase())).size === list.length, {
        message: "Enter each topic once.",
      }),
  })
  .refine(
    (p) =>
      p.end_date >= p.start_date &&
      (!p.exam_date || p.exam_date >= p.start_date) &&
      Date.parse(p.end_date) - Date.parse(p.start_date) <= 365 * 86400000,
    { message: "Use a target within one year of the start and check the exam date." },
  );
export const taskSchema = z.strictObject({
  plan_id: z.uuid(),
  title: word(140),
  subject: word(),
  topic: word(),
  description,
  priority: z.enum(priorities),
  task_type: z.enum(kinds),
  due_date: date,
  date,
  time: clock,
  duration_minutes: duration,
});
const id = z.uuid();
const revision = z.int().nonnegative();
const slot = z.strictObject({ id, date, time: clock });
export const command = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("plan"), revision, plan: planSchema }),
  z.strictObject({
    action: z.literal("insert"),
    revision,
    tasks: z.array(taskSchema).min(1).max(36),
  }),
  z.strictObject({ action: z.literal("edit"), revision, id, task: taskSchema }),
  z.strictObject({ action: z.literal("status"), revision, id, status: z.enum(statuses) }),
  z.strictObject({ action: z.literal("delete"), revision, id }),
  z
    .strictObject({
      action: z.literal("timer"),
      revision,
      id,
      event: z.enum(["start", "resume", "pause", "finish"]),
      minutes: duration.optional(),
    })
    .refine((c) => c.event !== "start" || c.minutes !== undefined),
  z.strictObject({ action: z.literal("suggest"), revision, id: id.optional() }),
  z.strictObject({ action: z.literal("move"), revision, tasks: z.array(slot).min(1).max(100) }),
  z.strictObject({ action: z.literal("generate"), adultDemo: z.literal(true), revision, id }),
]);
export const outline = z.strictObject({
  items: z
    .array(
      z.strictObject({
        topic: z.int().min(1).max(12),
        title: word(140),
        description: word(400),
        task_type: z.enum(kinds),
        priority: z.enum(priorities),
      }),
    )
    .min(1)
    .max(24),
});
export type Plan = z.infer<typeof planSchema> & { id: string };
export type Draft = z.infer<typeof taskSchema>;
export type Task = Omit<Draft, "date" | "time"> & {
  id: string;
  scheduled_at: string;
  status: (typeof statuses)[number];
  completed_at: string | null;
};
export type Session = {
  task_id: string | null;
  state: "running" | "paused" | "finished";
  target_minutes: number;
  running_since: string | null;
  elapsed_ms: number;
  ended_at: string | null;
  started_at: string;
};
export type Snapshot = {
  now: string;
  revision: number;
  plans: Plan[];
  tasks: Task[];
  sessions: Session[];
};
export type Command = z.infer<typeof command>;
export type Outline = z.infer<typeof outline>;
