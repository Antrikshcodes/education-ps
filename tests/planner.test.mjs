import assert from "node:assert/strict";
import { test } from "node:test";
import { registerHooks } from "node:module";
import { command, planSchema } from "../src/lib/planner/schema.ts";
import { elapsed, instant, local, monday, plus } from "../src/lib/planner/time.ts";
const hooks = registerHooks({
  resolve(spec, ctx, next) {
    return next(
      ["./time", "./schedule"].includes(spec) && ctx.parentURL?.includes("/lib/planner/")
        ? spec + ".ts"
        : spec,
      ctx,
    );
  },
});
const { Calendar, validate } = await import("../src/lib/planner/schedule.ts");
const { suggest } = await import("../src/lib/planner/reschedule.ts");
hooks.deregister();
const id = crypto.randomUUID();
const input = {
  title: "Mechanics",
  subject: "Physics",
  goal: "Final",
  description: "",
  focus: "balanced",
  topics: [{ name: "Force", difficulty: "hard" }],
  start_date: "2027-03-01",
  end_date: "2027-03-31",
  exam_date: "2027-03-15",
  timezone: "Asia/Kolkata",
  availability: {
    days: [1, 3],
    start: "08:00",
    end: "12:00",
    daily: 90,
    length: 30,
    limit: 2,
    gap: 10,
  },
};
const plan = { ...input, id };
const data = { revision: 0, now: "2027-03-01T01:00Z", plans: [plan], tasks: [], sessions: [] };
const work = {
  plan_id: id,
  title: "Study",
  description: "",
  subject: "Physics",
  topic: "Force",
  priority: "high",
  task_type: "learn",
  due_date: "2027-03-15",
  duration_minutes: 30,
};
const draft = { ...work, date: "2027-03-01", time: "08:00" };
const task = {
  ...work,
  id: crypto.randomUUID(),
  status: "pending",
  scheduled_at: "2027-03-01T02:30:00Z",
};
test("plan and task commands validate time zones, dates, daily budget, ownership and durations", () => {
  assert.ok(planSchema.safeParse(input).success);
  for (const delta of [
    { timezone: "Mars/Unknown" },
    { exam_date: "2027-02-01" },
    { topics: [] },
    { topics: [...input.topics, ...input.topics] },
    { availability: { ...input.availability, daily: 15 } },
  ])
    assert.equal(planSchema.safeParse({ ...input, ...delta }).success, false);
  const body = { revision: 0, action: "insert", tasks: [draft] };
  assert.ok(command.safeParse(body).success);
  assert.equal(command.safeParse({ ...body, user_id: id }).success, false);
  assert.equal(
    command.safeParse({ ...body, tasks: [{ ...draft, duration_minutes: 0 }] }).success,
    false,
  );
  assert.throws(() =>
    validate(data, { ...body, tasks: [{ ...draft, plan_id: crypto.randomUUID() }] }),
  );
  assert.equal(validate(data, body).tasks[0].scheduled_at, "2027-03-01T02:30:00.000Z");
});
test("calendar respects breaks, overlapping plans, availability, count, deadlines and daily minutes", () => {
  const calendar = new Calendar(data);
  calendar.book(plan, draft);
  const other = { ...plan, id: crypto.randomUUID() };
  for (const delta of [
    { time: "07:00" },
    { time: "08:10" },
    { time: "08:35" },
    { time: "11:45" },
    { date: "2027-03-02" },
    { date: "2027-03-17", due_date: "2027-03-31" },
    { time: "09:00", duration_minutes: 55 },
  ])
    assert.throws(() => calendar.book(other, { ...draft, ...delta }));
  assert.equal(calendar.next(other, work).time, "08:40");
  assert.equal(calendar.next(plan, work).date, "2027-03-03");
  assert.equal(calendar.next(plan, work, "2027-03-16"), null);
  assert.throws(() => validate(data, { action: "insert", tasks: [draft, draft] }));
  assert.throws(() =>
    validate(
      { ...data, tasks: [task, { ...task, status: "skipped", id }] },
      { action: "status", status: "pending", id },
    ),
  );
});
test("DST gaps and folds are rejected, account dates survive month and year boundaries", () => {
  assert.equal(instant("2027-03-14", "02:30", "America/New_York"), null);
  assert.equal(instant("2027-11-07", "01:30", "America/New_York"), null);
  assert.equal(local("2027-02-28T19:00Z", plan.timezone).date, "2027-03-01");
  assert.equal(monday("2027-03-07"), "2027-03-01");
  assert.equal(plus("2027-12-31", 1), "2028-01-01");
});
test("overdue proposals leave completed and active work alone and prioritize earlier deadlines", () => {
  const urgent = { ...task, id: crypto.randomUUID(), due_date: "2027-03-04" };
  const done = { ...task, id: crypto.randomUUID(), status: "completed" };
  const active = { ...task, id: crypto.randomUUID(), status: "in_progress" };
  const state = {
    ...data,
    now: "2027-03-02T10:00Z",
    tasks: [task, done, urgent, active],
    sessions: [{ task_id: active.id, state: "paused" }],
  };
  const before = structuredClone(state);
  const preview = suggest(state);
  assert.deepEqual(preview.tasks, [
    { id: urgent.id, date: "2027-03-03", time: "08:00" },
    { id: task.id, date: "2027-03-03", time: "08:40" },
  ]);
  assert.equal(validate(state, { action: "move", tasks: preview.tasks }).tasks.length, 2);
  assert.deepEqual(state, before);
  assert.throws(() => suggest({ ...state, now: "2027-03-17T10:00Z" }));
  assert.throws(() =>
    validate(state, { action: "move", tasks: [{ ...preview.tasks[0], id: done.id }] }),
  );
});
test("timer display restores accumulated milliseconds after refresh and holds while paused", () => {
  const now = Date.parse(data.now);
  assert.equal(elapsed({ running_since: data.now, elapsed_ms: 1200 }, now + 30500), 31700);
  assert.equal(elapsed({ running_since: null, elapsed_ms: 1200 }, now + 30500), 1200);
});

test("plan creation uses the earlier exam when the target date is later", () => {
  const create = { action: "plan", revision: 0, plan: input };
  assert.deepEqual(validate({ ...data, plans: [] }, create), create);
});
test("a future task in the first open slot can still move to a later time", () => {
  const state = { ...data, tasks: [task] };
  assert.deepEqual(suggest(state, task.id).tasks, [
    { id: task.id, date: "2027-03-01", time: "08:40" },
  ]);
});
