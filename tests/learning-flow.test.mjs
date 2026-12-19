import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { setupSupabase } from "./postgres.mjs";

test("one planner finish feeds elapsed analytics, scheduled progress and rewards exactly once", async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  const [a, b, plan] = Array.from({ length: 3 }, () => crypto.randomUUID());
  await setupSupabase(db, a, b);
  for (const f of readdirSync("supabase/migrations").sort())
    await db.exec(readFileSync("supabase/migrations/" + f, "utf8"));
  await db.exec(`set timezone='Asia/Kolkata'; set request.jwt.claim.sub='${a}';
 insert into study_plans(id,user_id,title,subject,description,goal,start_date,end_date,timezone,topics,availability,focus)
 values('${plan}','${a}','Final','Physics','','Exam',current_date-10,current_date+10,'Asia/Kolkata','[{}]','{}','exam');`);
  const scalar = async (sql) => (await db.query("select " + sql + " as result")).rows[0].result;
  const read = () => scalar("learning_rewards()");
  const id = crypto.randomUUID();
  await db.exec(`insert into study_tasks(id,user_id,plan_id,title,description,subject,topic,task_type,priority,status,due_date,scheduled_at,duration_minutes)
 values('${id}','${a}','${plan}','Timed study','','Physics','Light','learn','high','pending',current_date,now(),30);
 set role service_role`);
  const transition = (event, revision) =>
    db.query("select planner_change($1,$2,$3)", [
      a,
      revision,
      JSON.stringify({ action: "timer", id, event, minutes: 30 }),
    ]);
  await transition("start", 0);
  // Simulate 10 minutes elapsed on the server, independently of the 30-minute assignment.
  await db.exec(
    `reset role;update study_sessions set running_since=running_since-interval '10 minutes', started_at=started_at-interval '10 minutes' where task_id='${id}';set role service_role`,
  );
  await transition("finish", 1);

  await assert.rejects(transition("finish", 1), { code: "PT409" });
  await db.exec("set role authenticated");
  // The report sees the committed finish through a new transaction, just like a subsequent request.
  const report = await scalar("learning_analytics('7')");
  const total = (key) => report.days.reduce((n, d) => n + d[key], 0);
  assert.equal(total("sessions"), 1);
  assert.equal(total("completed_minutes"), 30);
  assert.equal(total("ms"), await scalar("(select elapsed_ms from study_sessions)"));
  assert.ok(total("ms") >= 600000);
  const { xp, goal, streak } = await read();
  assert.equal(goal.done, 30);
  assert.equal(streak.days, 1);
  assert.equal(xp.total, 95);
  assert.equal((await read()).xp.total, 95);
  await db.exec(`set request.jwt.claim.sub='${b}'`);
  assert.deepEqual((await scalar("learning_analytics('all')")).days, []);
  assert.equal((await read()).xp.total, 0);
});
