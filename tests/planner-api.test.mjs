import test, { after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { setupSupabase } from "./postgres.mjs";
import { startApp, formFor } from "./app.mjs";
const db = new PGlite();
let clock = "2027-03-01T06:00:00Z";
let fault = "",
  calls = 0;
async function claude(payload) {
  calls++;
  assert.equal(payload.model, "fixture-model");
  assert.match(payload.system, /untrusted/);
  assert.equal(payload.output_config.format.type, "json_schema");
  const input = JSON.parse(payload.messages[0].content);
  assert.equal(input.eligible.length, 1);
  assert.equal(input.eligible[0].name, "Light");
  assert.equal(input.context.quizzes[0].percentage, 40);
  assert.ok(input.context.notes[0].excerpt.includes("Refraction"));
  assert.equal(input.context.progress[0].mastery_score, 95);
  if (fault === "rate") return Response.json({ error: { message: "private" } }, { status: 429 });
  const item = {
    title: "Trace rays",
    description: "Draw a ray diagram.",
    topic: 1,
    task_type: "learn",
    priority: "high",
  };
  if (fault === "date") item.scheduled_at = "2020-05-01";
  return Response.json({
    type: "message",
    role: "assistant",
    stop_reason: "end_turn",
    content: [{ type: "text", text: JSON.stringify({ items: [item] }) }],
    usage: { input_tokens: 100, output_tokens: 10 },
  });
}
async function planner(req, name, user) {
  const args = await req.json();
  const write = name === "planner_change";
  if (write) assert.equal(args.p_owner, user.id);
  await db.exec(
    `reset role;set role ${write ? "service_role" : "authenticated"};set request.jwt.claim.sub='${user.id}'`,
  );
  const funcs = {
    planner_snapshot: ["planner_snapshot()", []],
    planner_context: ["planner_context($1)", [args.p_plan]],
    claim_planner_generation: ["claim_planner_generation()", []],
    planner_change: [
      "planner_change($1,$2,$3)",
      [args.p_owner, args.p_revision, JSON.stringify(args.p_data)],
    ],
  };
  const [sql, params] = funcs[name];
  const value = (await db.query("select " + sql + " as data", params)).rows[0].data;
  if (name === "planner_snapshot") value.now = clock;
  return Response.json(value);
}
const app = await startApp({ planner, claude });
after(async () => {
  await app.close();
  await db.close();
});
const { user, request } = app;
await setupSupabase(db, user.id, crypto.randomUUID());
for (const file of readdirSync("supabase/migrations").sort())
  await db.exec(readFileSync("supabase/migrations/" + file, "utf8"));
const doc = crypto.randomUUID();
await db.exec(`insert into public.documents(id,user_id,title,original_filename,file_type,file_size,storage_path,status,extracted_text,page_count)
 values('${doc}','${user.id}','Physics','physics.pdf','application/pdf',123,'${user.id}/${doc}/source.pdf','ready','Light',1);
 insert into study_notes(user_id,document_id,title,content) values('${user.id}','${doc}','Physics','Refraction');
 insert into topic_progress(user_id,document_id,topic_name,mastery_score) values('${user.id}','${doc}','Gravity',95);
 insert into quiz_sessions(user_id,document_id,title,total_questions,score,submitted_at) values('${user.id}','${doc}','Physics',5,2,now());`);
const { cookie } = await request("/login", {
  form: formFor((await request("/login")).html, {
    email: user.email,
    password: crypto.randomUUID(),
  }),
});
const url = "/api/planner";
const post = (body, auth = cookie, origin = "http://localhost:3000") =>
  request(url, {
    cookie: auth,
    method: "POST",
    body: Buffer.from(JSON.stringify(body)),
    extra: { origin, "content-type": "application/json" },
  });
const read = async (promise) => {
  const res = await promise;
  assert.equal(res.status, 200, res.html.slice(0, 130));
  return JSON.parse(res.html);
};
const plan = {
  title: "Final preparation",
  goal: "Pass physics",
  description: "",
  subject: "Physics",
  start_date: "2027-03-01",
  end_date: "2027-03-12",
  exam_date: "2027-03-10",
  timezone: "UTC",
  focus: "exam",
  topics: [
    { name: "Light", difficulty: "hard" },
    { name: "Gravity", difficulty: "medium" },
  ],
  availability: {
    start: "08:00",
    end: "10:00",
    days: [1, 2, 3, 4, 5],
    daily: 90,
    limit: 2,
    length: 30,
    gap: 10,
  },
};
const create = { action: "plan", revision: 0, plan };

test("planner rejects untrusted origins, unsigned requests and forged owner IDs", async () => {
  assert.equal((await request(url)).status, 401);
  assert.equal((await post(create, "")).status, 401);
  assert.equal((await post(create, cookie, "https://foreign.invalid")).status, 403);
  assert.equal((await post({ ...create, user_id: user.id })).status, 400);
  assert.equal((await post({ ...create, plan: { ...plan, timezone: "unknown" } })).status, 400);
  assert.equal((await read(request(url, { cookie }))).plans.length, 0);
});
test("production planner handles bad AI, builds a grounded preview and persists only reviewed activities", async () => {
  const state = await read(post(create));
  const id = state.plans[0].id;
  const generate = { action: "generate", revision: 1, id };
  assert.equal((await post(create)).status, 409);
  assert.equal((await post({ ...generate, id: crypto.randomUUID() })).status, 422);
  const key = process.env.ANTHROPIC_API_KEY;
  try {
    process.env.ANTHROPIC_API_KEY = "";
    assert.equal((await post(generate)).status, 503);
  } finally {
    process.env.ANTHROPIC_API_KEY = key;
  }
  fault = "rate";
  assert.equal((await post(generate)).status, 429);
  fault = "date";
  assert.equal((await post(generate)).status, 422);
  assert.equal(calls, 3);
  fault = "";
  const preview = await read(post(generate));
  assert.equal(preview.tasks.length, 2);
  assert.equal(preview.tasks[1].task_type, "revise");
  assert.equal(preview.tasks[1].date, "2027-03-02");
  assert.equal((await read(request(url, { cookie }))).tasks.length, 0);
  const insert = { action: "insert", revision: 1, tasks: preview.tasks };
  assert.equal(
    (await post({ ...insert, tasks: [preview.tasks[0], preview.tasks[0]] })).status,
    422,
  );
  const saved = await read(post(insert));
  assert.equal(saved.tasks.length, 2);
  const card = saved.tasks[0];
  const page = await request("/planner", { cookie });
  assert.equal(page.status, 200);
  for (const phrase of [
    "Generate schedule",
    "Trace rays",
    "Final preparation",
    "Reschedule my plan",
    "Agenda",
  ])
    assert.ok(page.html.includes(phrase), phrase);
  assert.ok((await request("/dashboard", { cookie })).html.includes("Begin next session"));
  assert.equal((await post({ ...generate, revision: 2 })).status, 422);
  const timer = { action: "timer", event: "start", minutes: 25, id: card.id, revision: 2 };
  assert.equal((await read(post(timer))).sessions[0].state, "running");
  assert.equal((await post(timer)).status, 409);
  const finished = await read(post({ ...timer, event: "finish", revision: 3 }));
  assert.equal(finished.tasks[0].status, "completed");
  assert.equal(finished.sessions.length, 1);
  const revisionTask = finished.tasks[1];
  const edit = {
    action: "edit",
    id: revisionTask.id,
    revision: 4,
    task: { ...preview.tasks[1], title: "Check diagrams" },
  };
  assert.equal((await read(post(edit))).tasks[1].title, "Check diagrams");
  clock = "2027-03-03T07:00:00Z";
  const suggested = await read(post({ action: "suggest", revision: 5 }));
  assert.deepEqual(suggested.tasks, [{ id: revisionTask.id, date: "2027-03-03", time: "08:00" }]);
  const before = await read(request(url, { cookie }));
  assert.equal(before.revision, 5);
  assert.equal(before.tasks[1].scheduled_at, revisionTask.scheduled_at);
  const moved = await read(post({ action: "move", revision: 5, tasks: suggested.tasks }));
  assert.equal(moved.tasks[0].scheduled_at, finished.tasks[0].scheduled_at);
  assert.equal(moved.tasks[0].status, "completed");
  assert.equal(Date.parse(moved.tasks[1].scheduled_at), Date.parse("2027-03-03T08:00Z"));
  const status = await read(
    post({ action: "status", id: revisionTask.id, status: "skipped", revision: 6 }),
  );
  assert.equal(status.tasks[1].status, "skipped");
  assert.equal((await read(post({ action: "delete", id: card.id, revision: 7 }))).tasks.length, 1);
});
