import type { Command, Draft, Plan, Snapshot, Task } from "./schema";
import { clock, deadline, instant, local, minute, minutes, plus, weekday } from "./time";

export class ScheduleError extends Error {}
export function findPlan(data: Snapshot, id: string) {
  const plan = data.plans.find((p) => p.id === id);
  if (!plan) throw new ScheduleError("Plan unavailable. Refresh the planner.");
  return plan;
}
export function findTask(data: Snapshot, id: string) {
  const task = data.tasks.find((t) => t.id === id);
  if (!task) throw new ScheduleError("Task unavailable. Refresh the planner.");
  return task;
}
export type Work = Omit<Draft, "date" | "time">;
type Entry = { start: number; end: number; plan: Plan };
export class Calendar {
  private days = new Map<string, Entry[]>();
  private now: number;
  constructor(data: Snapshot, omit = new Set<string>()) {
    this.now = Date.parse(data.now);
    const plans = new Map(data.plans.map((p) => [p.id, p]));
    for (const task of data.tasks) {
      if (omit.has(task.id) || task.status === "skipped") continue;
      const plan = plans.get(task.plan_id);
      if (!plan) throw new ScheduleError("Calendar changed. Please refresh.");
      const { date, time } = local(task.scheduled_at, plan.timezone);
      const start = minutes(time);
      this.reserve(date, { start, end: start + task.duration_minutes, plan });
    }
  }
  reserve(day: string, entry: Entry) {
    const items = this.days.get(day) ?? [];
    items.push(entry);
    this.days.set(
      day,
      items.sort((a, b) => a.start - b.start),
    );
  }
  // The strictest daily budget and largest adjacent break win across subjects.
  private fits(day: string, slot: Entry) {
    const entries = [...(this.days.get(day) ?? []), slot].sort((a, b) => a.start - b.start);
    let load = 0;
    for (const [i, e] of entries.entries()) {
      const prev = entries[i - 1];
      const gap = prev ? Math.max(prev.plan.availability.gap, e.plan.availability.gap) : 0;
      if (prev && e.start < prev.end + gap) return false;
      load += gap + e.end - e.start;
    }
    return entries.every(
      (e) => entries.length <= e.plan.availability.limit && load <= e.plan.availability.daily,
    );
  }
  book(plan: Plan, task: Draft, allowPast = false) {
    const a = plan.availability;
    const { date, time, due_date } = task;
    const start = minutes(time),
      end = start + task.duration_minutes;
    if (
      date < plan.start_date ||
      date > due_date ||
      due_date > deadline(plan) ||
      !a.days.includes(weekday(date)) ||
      start < minutes(a.start) ||
      end > minutes(a.end)
    )
      throw new ScheduleError(
        "Choose an available day and time within the plan, due date and exam limits.",
      );
    const from = instant(date, time, plan.timezone);
    if (
      from === null ||
      instant(date, clock(end), plan.timezone) !== from + task.duration_minutes * minute
    )
      throw new ScheduleError("This time crosses a clock change. Choose another slot.");
    if (!allowPast && from < this.now)
      throw new ScheduleError("Choose a future time. Refresh an expired preview.");
    const slot = { start, end, plan };
    if (!this.fits(date, slot))
      throw new ScheduleError(
        "This time conflicts with another task, a break or the daily study limit.",
      );
    this.reserve(date, slot);
    return new Date(from).toISOString();
  }
  next(plan: Plan, work: Work, earliest?: string, exclude?: Pick<Draft, "date" | "time">) {
    const a = plan.availability;
    const today = local(this.now, plan.timezone);
    const first = [today.date, plan.start_date, earliest ?? ""].sort().at(-1)!;
    const last = work.due_date < deadline(plan) ? work.due_date : deadline(plan);
    for (let day = first; day <= last; day = plus(day, 1)) {
      if (!a.days.includes(weekday(day))) continue;
      const occupied = this.days.get(day) ?? [];
      if (occupied.length >= a.limit || work.duration_minutes > a.daily) continue;
      const start = Math.max(
        minutes(a.start),
        day === today.date ? Math.ceil((minutes(today.time) + 2) / 5) * 5 : 0,
      );
      const candidates = new Set([
        start,
        ...occupied.map((e) => Math.max(start, e.end + Math.max(a.gap, e.plan.availability.gap))),
      ]);
      if (day === exclude?.date && candidates.delete(minutes(exclude.time))) {
        candidates.add(minutes(exclude.time) + work.duration_minutes + a.gap);
      }
      for (const time of [...candidates].sort((a, b) => a - b)) {
        const end = time + work.duration_minutes;
        if (end > minutes(a.end) || !this.fits(day, { start: time, end, plan })) continue;
        const draft = { ...work, date: day, time: clock(time) };
        try {
          this.book(plan, draft);
          return draft;
        } catch (error) {
          if (!(error instanceof ScheduleError)) throw error;
        }
      }
    }
    return null;
  }
}

export function asDraft(t: Task, p: Plan): Draft {
  const {
    plan_id,
    title,
    description,
    subject,
    topic,
    task_type,
    priority,
    due_date,
    duration_minutes,
  } = t;
  return {
    plan_id,
    title,
    description,
    subject,
    topic,
    task_type,
    priority,
    due_date,
    duration_minutes,
    ...local(t.scheduled_at, p.timezone),
  };
}
export function validate(data: Snapshot, cmd: Command) {
  if (cmd.action === "plan") {
    const plan = cmd.plan;
    if (data.plans.length && data.plans[0].timezone !== plan.timezone)
      throw new ScheduleError("Use the same time zone for every plan in this calendar.");
    if (
      plan.end_date < local(data.now, plan.timezone).date ||
      !new Calendar(data).next(
        { ...plan, id: "new" },
        {
          plan_id: "new",
          title: "",
          description: "",
          subject: plan.subject,
          topic: "",
          task_type: "study",
          priority: "medium",
          duration_minutes: plan.availability.length,
          due_date: deadline({ ...plan, id: "new" }),
        },
      )
    )
      throw new ScheduleError(
        "No session fits before the deadline. Adjust dates, availability or duration.",
      );
    return cmd;
  }
  if (cmd.action === "insert" || cmd.action === "edit") {
    const old = cmd.action === "edit" ? findTask(data, cmd.id) : null;
    const calendar = new Calendar(data, new Set(old ? [old.id] : []));
    const tasks = (cmd.action === "insert" ? cmd.tasks : [cmd.task]).map((draft) => {
      const plan = findPlan(data, draft.plan_id);
      if (old && (old.plan_id !== plan.id || old.status === "completed"))
        throw new ScheduleError("Reopen this task before editing its schedule.");
      const prev = old && asDraft(old, plan);
      const unchanged =
        !!prev &&
        prev.date === draft.date &&
        prev.time === draft.time &&
        prev.duration_minutes === draft.duration_minutes;
      const scheduled_at = calendar.book(plan, draft, unchanged);
      return { ...draft, id: old?.id, scheduled_at };
    });
    return { action: cmd.action, tasks };
  }
  if (cmd.action === "move") {
    const ids = new Set(cmd.tasks.map((t) => t.id));
    if (ids.size !== cmd.tasks.length) throw new ScheduleError("Remove duplicate moves.");
    const calendar = new Calendar(data, ids);
    const tasks = cmd.tasks.map((slot) => {
      const task = findTask(data, slot.id);
      if (task.status === "completed" || task.status === "skipped")
        throw new ScheduleError("Only unfinished tasks can move.");
      const plan = findPlan(data, task.plan_id);
      return {
        id: task.id,
        scheduled_at: calendar.book(plan, { ...asDraft(task, plan), ...slot }),
      };
    });
    return { action: "move", tasks };
  }
  if (cmd.action === "status" || cmd.action === "timer" || cmd.action === "delete") {
    const task = findTask(data, cmd.id);
    if (cmd.action === "status" && task.status === "skipped" && cmd.status !== "skipped") {
      const p = findPlan(data, task.plan_id);
      new Calendar(data).book(p, asDraft(task, p), true);
    }
    if (
      cmd.action === "timer" &&
      cmd.event === "start" &&
      data.sessions.some((s) => s.task_id === task.id)
    )
      throw new ScheduleError(
        "This task already has a timer. Create a new task for another timed session.",
      );
    return cmd;
  }
  throw new ScheduleError("Preview this operation first.");
}
