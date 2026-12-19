import { test, after, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { setupSupabase } from "./postgres.mjs";

const db = new PGlite();
const [a, b, plan, doc, deck, card] = Array.from({ length: 6 }, () => crypto.randomUUID());
await setupSupabase(db, a, b);
for (const f of readdirSync("supabase/migrations").sort())
  await db.exec(readFileSync("supabase/migrations/" + f, "utf8"));
after(() => db.close());
beforeEach(() =>
  db.exec(`begin; set timezone='Asia/Kolkata'; set request.jwt.claim.sub='${a}';
 insert into study_plans(id,user_id,title,subject,description,goal,start_date,end_date,timezone,topics,availability,focus)
 values('${plan}','${a}','Final','Physics','','Exam',current_date-10,current_date+10,'Asia/Kolkata','[{}]','{}','exam');
 insert into documents(id,user_id,title,storage_path,original_filename) values
 ('${doc}','${a}','Optics','${a}/${doc}/source.pdf','optics.pdf');`),
);
afterEach(() => db.exec("rollback"));
const scalar = async (sql) => (await db.query("select " + sql + " as result")).rows[0].result;
const read = () => scalar("learning_rewards()");
const claim = () => scalar("claim_reward_notifications()");
const sessions = (times, ms = 300000) =>
  db.exec(`insert into study_sessions(user_id,started_at,ended_at,state,elapsed_ms,target_minutes)
 select '${a}',d-interval '1 hour',d,'finished',${ms},30 from (${times}) x(d)`);
async function denied(sql, code = "42501") {
  await db.exec("savepoint attempt");
  await assert.rejects(db.exec(sql), { code });
  await db.exec("rollback to attempt");
}
test("empty history, exact level boundaries and increasing XP intervals", async () => {
  const { xp, achievements, streak } = await read();
  assert.deepEqual(xp, { total: 0, level: 1, start: 0, next: 100 });
  assert.equal(achievements.length, 16);
  assert.ok(achievements.every((x) => !x.unlocked && !x.progress));
  assert.deepEqual(streak, { current: 0, longest: 0, days: 0, last: null });
  for (const [value, level] of [
    [99, 1],
    [100, 2],
    [399, 2],
    [400, 3],
    [900, 4],
  ]) {
    assert.equal((await scalar("learnova_rewards.progression(" + value + ")")).level, level);
  }
});
test("short, impossible and future timers earn nothing; duplicate finishes cannot mint XP", async () => {
  await sessions("select now()", 299999);
  await sessions("select now()", 4000000);
  await sessions("select now()+interval '1 day'");
  assert.equal((await read()).xp.total, 0);
  await sessions("select now()");
  await db.exec("update study_sessions set state='finished'");
  assert.equal((await read()).xp.total, 30);
  assert.equal(await scalar("(select count(*) from xp_transactions)"), 2);
  await db.exec("savepoint undo");
  await sessions("select now()");
  await db.exec("rollback to undo");
  assert.equal((await read()).xp.total, 30);
});
test("local midnight, same-day deduplication, longest run, grace and expiry", async () => {
  await sessions(
    "select current_date::timestamptz - i*interval '1 day' from generate_series(4,10) i",
  );
  await sessions(
    "values(current_date::timestamptz-interval '1 second'),(current_date::timestamptz-interval '1 hour')",
  );
  const yesterday = await read();
  assert.equal(yesterday.streak.current, 1);
  assert.equal(yesterday.streak.days, 8);
  await sessions("select current_date::timestamptz");
  const { streak, today, achievements } = await read();
  assert.deepEqual(streak, { current: 2, longest: 7, last: today, days: 9 });
  assert.equal((await scalar(`learnova_rewards.streak('${a}',current_date+2)`)).current, 0);
  assert.deepEqual(
    achievements.filter((x) => x.unlocked && x.category === "Consistency").map((x) => x.reward),
    [30, 100],
  );
  const alerts = await claim();
  assert.ok(alerts.some((x) => x.fresh && x.kind === "level"));
  assert.equal(alerts.filter((x) => x.kind === "streak" && x.fresh).length, 2);
  assert.ok((await claim()).every((x) => !x.fresh));
});
test("planner goal, first completed plan and task toggle are idempotent", async () => {
  await db.exec(`set role service_role; insert into study_tasks(user_id,plan_id,title,description,subject,topic,task_type,priority,status,due_date,scheduled_at,duration_minutes)
 values('${a}','${plan}','Study','','Physics','Light','learn','high','pending',current_date,now(),30);
 update study_tasks set status='completed',completed_at=now();
 update study_tasks set status='pending',completed_at=null;
 update study_tasks set status='completed',completed_at=now();
 set role authenticated`);
  const { xp, goal } = await read();
  assert.deepEqual(goal, { metric: "schedule", target: 30, done: 30, earned: true });
  assert.equal(xp.total, 65);
  assert.equal((await claim()).filter((x) => x.kind === "goal").length, 1);
});
test("custom minutes use real durations and cannot pay twice after a goal change", async () => {
  await scalar("set_learning_goal('minutes',10,'UTC')");
  await sessions("select now()");
  assert.equal((await read()).goal.done, 5);
  await sessions("select now()");
  assert.ok((await read()).goal.earned);
  await denied("select set_learning_goal('minutes',5,'UTC')", "PT429");
  await db.exec("update learning_goals set updated_at=now()-interval '1 minute'");
  const changed = await scalar("set_learning_goal('minutes',5,'UTC')");
  assert.equal(changed.zone, "Asia/Kolkata");
  assert.equal(changed.xp.total, 80);
  await denied("select set_learning_goal('tasks',0,'UTC')", "22023");
});
test("scored quizzes, high scores, same-set retakes, topic evidence and quiz goals", async () => {
  await scalar("set_learning_goal('questions',5,'UTC')");
  const items = Array.from({ length: 5 }, () => ({
    id: crypto.randomUUID(),
    topic: "Light",
    correct: 1,
  }));
  const attempt = (score, answers, qs = items) =>
    db.query(
      `insert into quiz_sessions(user_id,document_id,title,document_title,total_questions,settings,assessment,answers,submitted_at,score)
 values($1,$2,'Quiz','Optics',5,'{}',$3,$4,case when $5::int is null then null else now() end,$5)`,
      [a, doc, JSON.stringify(qs), JSON.stringify(answers), score],
    );
  await attempt(null, [1, 1, 1, 1, 1]);
  await attempt(0, [null, null, null, null, null]);
  assert.equal((await read()).xp.total, 0);
  await attempt(5, [1, 1, 1, 1, 1]);
  const { xp, achievements, goal } = await read();
  assert.deepEqual(xp, { level: 2, total: 140, start: 100, next: 400 });
  assert.equal(goal.done, 5);
  assert.deepEqual(
    achievements
      .filter((x) => x.unlocked)
      .map((x) => x.id)
      .sort(),
    ["perfect", "quiz", "topic"],
  );
  await attempt(5, [1, 1, 1, 1, 1], items.toReversed());
  assert.deepEqual((await read()).xp, xp);
  await attempt(
    4,
    [1, 1, 1, 1, 0],
    items.map((x) => ({ ...x, id: crypto.randomUUID() })),
  );
  assert.equal((await read()).xp.total, 180);
  await db.exec("delete from documents");
  assert.equal((await read()).xp.total, 180);
  assert.equal((await claim()).filter((x) => x.kind === "level").length, 1);
});
test("only a cleared deck pays session XP; stale ratings and cross-user actions fail", async () => {
  await db.exec(`insert into flashcard_decks(id,user_id,document_id,title) values('${deck}','${a}','${doc}','Deck');
 insert into flashcards(user_id,document_id,deck_id,id,front,back)
 values('${a}','${doc}','${deck}','${card}','Front','Back'),
 ('${a}','${doc}','${deck}',gen_random_uuid(),'Second','Answer');
 set role authenticated`);
  await scalar("set_learning_goal('reviews',2,'UTC')");
  const rate = `select rate_flashcard('${deck}','${card}',0,'good')`;
  await db.exec(`set request.jwt.claim.sub='${b}'`);
  await denied(rate);
  await db.exec(`set request.jwt.claim.sub='${a}'`);
  await db.exec(rate);
  assert.equal((await read()).xp.total, 10);
  await denied(rate, "PT409");
  await db.exec(`select rate_flashcard(deck_id,id,0,'easy') from flashcards where review_count=0`);
  const { goal, xp } = await read();
  assert.equal(goal.done, 2);
  assert.equal(xp.total, 55);
});
test("RLS, private helpers, forbidden writes, nonnegative amounts and account deletion", async () => {
  await sessions("select now()");
  await denied("update xp_transactions set xp_amount=-1", "23514");
  await db.exec("set role authenticated");
  await scalar("set_learning_goal('tasks',3,'UTC')");
  for (const table of ["xp_transactions", "learning_goals", "reward_notifications"]) {
    await denied("insert into " + table + " default values");
    await denied("delete from " + table);
  }
  await denied("update xp_transactions set xp_amount=500");
  await denied("update xp_transactions set reference_id='days30'");
  await denied(`select learnova_rewards.unlock('${a}',current_date)`);
  await denied(`select learnova_rewards.credit('${a}','quiz','fake',current_date,now())`);
  await db.exec(`set request.jwt.claim.sub='${b}'`);
  for (const table of ["xp_transactions", "learning_goals", "reward_notifications"])
    assert.deepEqual((await db.query("select * from " + table)).rows, []);
  assert.equal((await read()).xp.total, 0);
  assert.deepEqual(await claim(), []);
  await db.exec("set role anon");
  for (const sql of [
    "learning_rewards()",
    "claim_reward_notifications()",
    "set_learning_goal('tasks',1,'UTC')",
  ])
    await denied("select " + sql);
  await db.exec(`reset role;delete from auth.users where id='${a}'`);
  assert.deepEqual((await db.query("select * from xp_transactions")).rows, []);
});
test("DST and planner timezone changes retain original activity dates and daily limits", async () => {
  await db.exec("update study_plans set timezone='America/New_York'");
  await sessions(
    "values ('2025-03-09 04:59Z'::timestamptz),('2025-03-09 05:00Z'),('2025-03-10 04:00Z')",
  );
  await db.exec("update study_plans set timezone='UTC'");
  assert.equal((await read()).streak.longest, 3);
  await sessions("select now() from generate_series(1,14)");
  assert.equal(
    await scalar(
      "(select sum(xp_amount) from xp_transactions where kind='session' and occurred_at=now())",
    ),
    240,
  );
});
test("all sixteen milestones unlock once when their actual thresholds are met", async () => {
  await sessions("select now()-i*interval '1 day' from generate_series(0,49) i", 3600000);
  const timed = (await read()).achievements.filter((x) => x.unlocked);
  assert.deepEqual(timed.map((x) => x.id).sort(), [
    "days14",
    "days3",
    "days30",
    "days7",
    "hours10",
    "hours50",
    "session",
  ]);
  await db.exec(`
 insert into flashcard_decks(id,user_id,document_id,title) values('${deck}','${a}','${doc}','Deck');
 insert into flashcards(user_id,document_id,deck_id,front,back)
 select '${a}','${doc}','${deck}','Term '||i,'Answer' from generate_series(1,100) i;
 set role authenticated;
 select rate_flashcard(deck_id,id,0,'good') from flashcards;
 reset role;
 insert into study_tasks(user_id,plan_id,title,description,subject,topic,task_type,priority,status,due_date,scheduled_at,duration_minutes,completed_at)
 values('${a}','${plan}','Study','','Physics','Light','learn','high','completed',current_date,now(),30,now());
 insert into quiz_sessions(user_id,document_id,title,document_title,total_questions,settings,assessment,answers,submitted_at,score)
 select '${a}','${doc}','Revision','Physics',5,'{}',
 jsonb_agg(jsonb_build_object('id',gen_random_uuid(),'topic','Topic '||i,'correct',1)),
 '[1,1,1,1,1]',now(),5 from generate_series(1,10) i cross join generate_series(1,5) j group by i;`);
  const data = await read();
  assert.equal(data.streak.longest, 50);
  assert.equal(data.achievements.filter((x) => x.unlocked && x.progress === x.target).length, 16);
  await db.exec("update quiz_sessions set submitted_at=submitted_at");
  assert.equal(await scalar("(select count(*) from xp_transactions where kind='achievement')"), 16);
  assert.equal((await read()).xp.total, data.xp.total);
});
test("moving west preserves lifetime dates without crediting tomorrow to today's run", async () => {
  await sessions("values ('2025-02-01 00:00Z'::timestamptz),('2025-02-02 00:00Z')");
  const report = await scalar(`learnova_rewards.streak('${a}',date '2025-02-01')`);
  assert.deepEqual(report, { current: 1, longest: 2, days: 2, last: "2025-02-02" });
});
