import type { Snapshot } from "./schema";
import { Calendar, asDraft, findPlan, findTask, ScheduleError } from "./schedule";
import { overdue, unfinished } from "./time";

export function suggest(data: Snapshot, id?: string) {
  const active = data.sessions.find((s) => s.state !== "finished")?.task_id;
  const priority = { critical: 0, high: 1, medium: 2, low: 3 };
  const candidates = (id ? [findTask(data, id)] : data.tasks.filter((t) => overdue(t, data.now)))
    .filter((t) => unfinished(t) && t.id !== active)
    .sort(
      (a, b) =>
        a.due_date.localeCompare(b.due_date) ||
        priority[a.priority] - priority[b.priority] ||
        a.scheduled_at.localeCompare(b.scheduled_at),
    );
  if (!candidates.length) throw new ScheduleError("No unfinished tasks need a new time.");
  // Leave every original slot reserved until its replacement is known.
  const tasks = [];
  const pending = [...data.tasks];
  for (const task of candidates.slice(0, 100)) {
    const plan = findPlan(data, task.plan_id);
    const draft = asDraft(task, plan);
    const calendar = new Calendar({ ...data, tasks: pending }, new Set([task.id]));
    const replacement = calendar.next(plan, draft);
    if (!replacement || (replacement.date === draft.date && replacement.time === draft.time))
      continue;
    const scheduled_at = new Calendar({ ...data, tasks: pending }, new Set([task.id])).book(
      plan,
      replacement,
    );
    pending[pending.indexOf(task)] = { ...task, scheduled_at };
    tasks.push({ id: task.id, date: replacement.date, time: replacement.time });
  }
  if (!tasks.length)
    throw new ScheduleError(
      "No free time before the deadlines. Adjust the task’s due date or choose another time manually.",
    );
  return { tasks, unscheduled: candidates.length - tasks.length };
}
