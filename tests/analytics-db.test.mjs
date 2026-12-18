import { startApp, formFor } from "./app.mjs";
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { setupSupabase } from "./postgres.mjs";
import { snapshotSchema } from "../src/lib/analytics/schema.ts";

const db = new PGlite();
after(() => db.close());
const uuid = () => crypto.randomUUID();
let mode = "live";
const app = await startApp({
  analytics: async (range, user) => {
    await login(user.id);
    if (mode === "failure")
      return Response.json({ error: "sensitive database detail" }, { status: 500 });
    const snapshot = await load(range);
    if (mode === "empty")
      return Response.json({ ...snapshot, days: [], topics: [], decks: [], performance: [] });
    return Response.json(snapshot);
  },
});
after(() => app.close());
const a = app.user.id;
const [b, doc, deck, card, plan] = Array.from({ length: 5 }, uuid);
await setupSupabase(db, a, b);
for (const f of readdirSync("supabase/migrations").sort())
  await db.exec(readFileSync("supabase/migrations/" + f, "utf8"));
await db.exec(`
set timezone='Asia/Kolkata';
insert into documents(id,user_id,title,subject,storage_path,original_filename) values
 ('${doc}','${a}','Optics','Physics','${a}/${doc}/source.pdf','optics.pdf');
insert into study_plans(id,user_id,title,subject,description,goal,start_date,end_date,timezone,topics,availability,focus)
 values('${plan}','${a}','Final','Physics','','Exam',current_date-10,current_date+10,'Asia/Kolkata','[{}]','{}','exam');
insert into study_sessions(user_id,started_at,ended_at,state,elapsed_ms,target_minutes)
 select '${a}',d-interval '1 hour',d,'finished',1200000,30 from (values
 (current_date::timestamptz-interval '6 days'),(current_date::timestamptz-interval '6 days 1 second'),
 (now()-interval '45 days'),(now()-interval '125 days'),(now()+interval '1 hour')) x(d);
insert into study_sessions(user_id,state,elapsed_ms,target_minutes) values ('${a}','paused',300000,20);
insert into study_tasks(user_id,plan_id,title,description,subject,topic,task_type,priority,status,due_date,scheduled_at,duration_minutes,completed_at)
 select '${a}','${plan}','Revision','','Physics','Waves','revise','high',s,current_date+2,current_date::timestamptz+i*interval '1 day',30,
 case when s='completed' then now() end from (values ('pending',0),('completed',-1),('skipped',-2),('pending',2)) x(s,i);
insert into quiz_sessions(document_title,user_id,document_id,title,total_questions,settings,score,submitted_at,assessment,answers)
 select 'Optics','${a}','${doc}','Light',5,'{}',s,d,
 '[{"topic":"Light","correct":false,"text":"hidden key"},{"topic":"Light","correct":1},{"topic":"Light","correct":2},{"topic":"Light","correct":2},{"topic":"Light","correct":1}]',
 '[false,1,2,2,null]' from (values (4,now()-interval '1 day'),(null,null),(4,now()+interval '1 day')) x(s,d);
insert into flashcard_decks(id,user_id,document_id,title) values ('${deck}','${a}','${doc}','Optics deck');
insert into flashcards(user_id,document_id,deck_id,id,front,back,topic,stage,review_at)
 values ('${a}','${doc}','${deck}','${card}','Secret prompt','Secret answer','Light','mastered',now()-interval '1 hour'),
 ('${a}','${doc}','${deck}',gen_random_uuid(),'Term','Definition','Light','learning',current_date+2);
insert into flashcard_reviews(user_id,flashcard_id,rating,reviewed_at,previous_interval_days,next_interval_days)
 values ('${a}','${card}','again',now()-interval '2 days',0,0),
 ('${a}','${card}','easy',now()-interval '1 day',0,4),
 ('${a}','${card}','hard',now()+interval '1 day',4,5);
insert into topic_progress(user_id,document_id,topic_name,mastery_score) values ('${a}','${doc}','Unverified',100);
set timezone='UTC';`);
const login = (owner) =>
  db.exec(`reset role;set role authenticated; set request.jwt.claim.sub='${owner}'`);
async function load(range = "7") {
  const { rows } = await db.query("select learning_analytics($1) as data", [range]);
  return snapshotSchema.parse(rows[0].data);
}
test("local midnight is inclusive and every window excludes future or paused sessions", async () => {
  await login(a);
  for (const [range, expected] of [
    ["7", 1],
    ["30", 2],
    ["90", 3],
    ["all", 4],
  ]) {
    const report = await load(range);
    assert.equal(report.zone, "Asia/Kolkata");
    assert.equal(
      report.days.reduce((n, d) => n + d.ms, 0),
      1200000 * expected,
    );
    assert.equal(
      report.days.reduce((n, d) => n + d.sessions, 0),
      expected,
    );
    if (range === "7") assert.equal(report.days[0].day, report.start);
  }
  await assert.rejects(load("365"), { code: "22023" });
});
test("completed attempts and distinct reviewed cards aggregate without leaking answers", async () => {
  await login(a);
  const report = await load();
  assert.equal(report.performance.length, 1);
  assert.equal(report.performance[0].attempts, 1);
  assert.equal(report.performance[0].points, 80);
  const evidence = report.topics.find((t) => t.name === "Light");
  assert.deepEqual(
    [evidence.questions, evidence.correct, evidence.cards, evidence.recalled],
    [5, 4, 1, 1],
  );
  const d = report.decks[0];
  assert.deepEqual([d.total, d.mastered, d.due, d.reviewed, d.upcoming], [2, 1, 1, 1, 1]);
  assert.equal(
    report.days.reduce((n, d) => n + d.reviews, 0),
    2,
  );
  assert.equal(
    report.days.reduce((n, d) => n + d.planned, 0),
    60,
  );
  assert.equal(
    report.days.reduce((n, d) => n + d.completed_minutes, 0),
    30,
  );
  assert.doesNotMatch(
    JSON.stringify((await db.query("select learning_analytics('all')")).rows),
    /Secret answer|hidden key|mastery_score|assessment|answers/,
  );
});
test("another student sees no private totals or quiz topics and anonymous access is denied", async () => {
  await login(b);
  const report = await load("all");
  for (const rows of [report.days, report.decks, report.performance, report.topics])
    assert.deepEqual(rows, []);
  assert.deepEqual((await db.query("select * from analytics_quiz_topics('-infinity')")).rows, []);
  await db.exec("reset role;set role anon;");
  await assert.rejects(load(), { code: "42501" });
  await assert.rejects(db.query("select * from analytics_quiz_topics('-infinity')"), {
    code: "42501",
  });
});

test("private analytics API enforces login and a single supported filter", async () => {
  const { request, user } = app;
  const url = "/api/analytics";
  assert.equal((await request(url)).status, 401);
  const { cookie } = await request("/login", {
    form: formFor((await request("/login")).html, { email: user.email, password: uuid() }),
  });
  for (const filter of [
    "range=13",
    "range=7&range=30",
    "user_id=" + b,
    "score=100",
    "range=7&zone=UTC",
  ])
    assert.equal((await request(url + "?" + filter, { cookie })).status, 400);
  for (const [range, count] of [
    ["7", 1],
    ["30", 2],
    ["90", 3],
    ["all", 4],
  ]) {
    const response = await request(url + "?range=" + range, { cookie });
    assert.equal(response.status, 200);
    assert.match(response.headers["cache-control"], /private.*no-store/);
    const value = JSON.parse(response.html);
    assert.equal(value.activity.range.sessions, count);
    assert.equal(value.quizzes.average, 80);
    assert.equal(value.cards.reviewed, 1);
    assert.equal(value.topics.mastered, 0);
    assert.doesNotMatch(response.html, /Secret answer|hidden key|mastery_score|assessment|answers/);
  }
  const html = (await request("/analytics?range=30", { cookie })).html;
  for (const label of [
    "Learning analytics",
    "Quiz performance",
    "Topic mastery",
    "Study goals",
    "Study insights",
    "Optics deck",
    "Physics",
    "Daily values",
    "80%",
    "40m",
    "Asia/Kolkata",
  ])
    assert.ok(html.includes(label), label);
  assert.doesNotMatch(html, /Secret answer|hidden key|12h 30m/);
  assert.ok(!html.includes(process.env.SUPABASE_SERVICE_ROLE_KEY));
  const home = await request("/dashboard", { cookie });
  assert.ok(home.html.includes("20m"));
  assert.ok(home.html.includes("View analytics"));
  mode = "empty";
  assert.match((await request("/analytics", { cookie })).html, /No activity in this period/);
  mode = "failure";
  const failure = await request(url, { cookie });
  assert.equal(failure.status, 502);
  assert.doesNotMatch(failure.html, /sensitive database detail/);
  mode = "live";
});
