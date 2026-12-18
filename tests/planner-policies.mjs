import assert from "node:assert/strict";
export async function verifyPlanner(db, a, b) {
  const rows = async (sql) => (await db.query(sql)).rows;
  const role = (who) =>
    db.exec(`reset role;set role authenticated;set request.jwt.claim.sub='${who}'`);
  const writer = () => db.exec("reset role;set role service_role");
  const read = async () => (await rows("select public.planner_snapshot() as data"))[0].data;
  const change = (revision, cmd, user = a) =>
    db.query("select planner_change($1,$2,$3)", [user, revision, JSON.stringify(cmd)]);
  const plan = {
    title: "Study",
    subject: "Physics",
    goal: "Prepare",
    description: "",
    focus: "exam",
    topics: [{ name: "Light", difficulty: "hard" }],
    start_date: "2027-03-01",
    end_date: "2027-03-10",
    exam_date: null,
    timezone: "Asia/Kolkata",
    availability: {
      days: [1, 2],
      start: "08:00",
      end: "12:00",
      daily: 120,
      limit: 3,
      length: 30,
      gap: 5,
    },
  };
  await role(a);
  await assert.rejects(change(0, { action: "plan", plan }), { code: "42501" });
  await writer();
  await change(0, { action: "plan", plan });
  await assert.rejects(change(0, { action: "plan", plan }), { code: "PT409" });
  await role(a);
  const [{ id: plan_id }] = (await read()).plans;
  const context = async () => (await rows(`select planner_context('${plan_id}') as data`))[0].data;
  const quota = async () => (await rows("select claim_planner_generation() as ok"))[0].ok;
  for (let i = 0; i < 5; i++) assert.equal(await quota(), true);
  assert.equal(await quota(), false);
  await db.exec(`reset role;insert into topic_progress(user_id,document_id,topic_name,mastery_score)
     select '${a}',id,'Light',90 from documents where user_id='${a}';`);
  await role(a);
  assert.equal((await context()).progress[0].mastery_score, 90);
  const task = {
    plan_id,
    title: "Read",
    description: "",
    subject: "Physics",
    topic: "Light",
    task_type: "learn",
    priority: "high",
    due_date: plan.end_date,
    scheduled_at: "2027-03-01T03:00:00Z",
    duration_minutes: 30,
  };
  const add = { action: "insert", tasks: [task] };
  await writer();
  await assert.rejects(change(0, add, b), { code: "23503" });
  await assert.rejects(change(1, { action: "insert", tasks: [task, task] }), { code: "PT409" });
  await change(1, add);
  await role(a);
  const state = await read();
  assert.equal(state.tasks.length, 1);
  const id = state.tasks[0].id;
  await role(b);
  assert.deepEqual((await context()).progress, []);
  assert.deepEqual((await read()).tasks, []);
  assert.deepEqual((await read()).plans, []);
  await assert.rejects(rows("update study_tasks set title='bad'"), { code: "42501" });
  await writer();
  await assert.rejects(change(0, { action: "delete", id }, b), { code: "42501" });
  const timer = (event) => ({ action: "timer", id, event, minutes: 30 });
  await assert.rejects(change(0, timer("start"), b), { code: "42501" });
  await assert.rejects(rows(`insert into study_sessions(user_id,task_id) values('${b}','${id}')`), {
    code: "23503",
  });
  await change(2, { action: "edit", tasks: [{ ...task, id, title: "Read chapter" }] });
  await change(3, { action: "status", id, status: "in_progress" });
  await change(4, timer("start"));
  await assert.rejects(change(5, timer("start")), { code: "23505" });
  await assert.rejects(change(5, { action: "delete", id }), { code: "PT409" });
  await db.exec(
    "reset role;update study_sessions set running_since=running_since-interval '90 seconds';set role service_role",
  );
  await change(5, timer("pause"));
  await role(a);
  const paused = (await read()).sessions[0];
  assert.equal(paused.state, "paused");
  assert.ok(paused.elapsed_ms >= 90000 && paused.elapsed_ms < 95000);
  await role(b);
  assert.deepEqual((await read()).sessions, []);
  await db.exec(
    "reset role;update study_sessions set started_at=started_at-interval '1 hour';set role service_role",
  );
  await change(6, timer("resume"));
  await change(7, timer("finish"));
  await assert.rejects(change(8, timer("finish")), { code: "42501" });
  await role(a);
  const finished = await read();
  assert.equal(finished.tasks[0].status, "completed");
  assert.equal(finished.sessions.length, 1);
  assert.ok(
    finished.sessions[0].elapsed_ms >= paused.elapsed_ms && finished.sessions[0].elapsed_ms < 96000,
  );
  await writer();
  await assert.rejects(
    change(8, { action: "move", tasks: [{ id, scheduled_at: task.scheduled_at }] }),
    { code: "42501" },
  );
  await change(8, { action: "delete", id });
  await role(a);
  assert.equal((await read()).sessions[0].task_id, null);
}
