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
