import { test, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { setupSupabase } from "./postgres.mjs";
import { startApp, formFor } from "./app.mjs";

const db = new PGlite();
let fail = false;
const app = await startApp({
  rewards: async (req, name, user) => {
    if (fail) return Response.json({ error: "private SQL detail" }, { status: 500 });
    const args = await req.json();
    assert.equal(args.p_owner, undefined);
    assert.equal(args.user_id, undefined);
    await db.exec(`reset role;set role authenticated;set request.jwt.claim.sub='${user.id}'`);
    const change = name === "set_learning_goal";
    try {
      const { rows } = await db.query(
        "select " + name + (change ? "($1,$2,$3)" : "()") + " as data",
        change ? [args.p_metric, args.p_target, args.p_zone] : [],
      );
      return Response.json(rows[0].data);
    } catch (error) {
      return Response.json({ code: error.code }, { status: 400 });
    }
  },
});
after(async () => {
  await app.close();
  await db.close();
});
const { user, request } = app;
const other = crypto.randomUUID();
await setupSupabase(db, user.id, other);
for (const file of readdirSync("supabase/migrations").sort()) {
  if (file.endsWith("_learning_rewards.sql")) {
    await db.exec(`insert into study_sessions(user_id,started_at,ended_at,state,elapsed_ms,target_minutes)
 values('${other}',now()-interval '10 minutes',now(),'finished',600000,10)`);
  }
  await db.exec(readFileSync("supabase/migrations/" + file, "utf8"));
}
const { cookie } = await request("/login", {
  form: formFor((await request("/login")).html, {
    email: user.email,
    password: crypto.randomUUID(),
  }),
});
const url = "/api/rewards";
const post = (command, options = {}) =>
  request(url, {
    cookie,
    method: "POST",
    body: Buffer.from(JSON.stringify(command)),
    extra: { origin: "http://localhost:3000", "content-type": "application/json" },
    ...options,
  });
const claim = { action: "notifications" };
const goal = { action: "goal", metric: "minutes", target: 10, zone: "Asia/Kolkata" };
test("import eligible Phase 10 history without replaying celebrations or crossing accounts", async () => {
  await db.exec(`set role authenticated;set request.jwt.claim.sub='${other}'`);
  const { rows } = await db.query(
    "select learning_rewards() as snapshot,claim_reward_notifications() as items",
  );
  assert.equal(rows[0].snapshot.xp.total, 30);
  assert.ok(rows[0].items.every((x) => !x.fresh));
  const empty = await request(url, { cookie });
  assert.equal(empty.status, 200);
  assert.equal(JSON.parse(empty.html).xp.total, 0);
  assert.match(empty.headers["cache-control"], /private.*no-store/);
  const screen = await request("/achievements", { cookie });
  assert.match(screen.html, /Get started with a five-minute timer/);
  assert.match(screen.html, /First study session/);
  assert.match(screen.html, /Thirty days strong/);
});
test("authenticated reward API denies forged credits, origin mismatch and bad goals", async () => {
  assert.equal((await request(url)).status, 401);
  assert.equal((await post(claim, { cookie: "" })).status, 401);
  assert.equal((await request(url + "?user_id=" + other, { cookie })).status, 400);
  assert.equal((await post(goal, { extra: { origin: "https://invalid.example" } })).status, 403);
  for (const input of [
    { ...claim, user_id: other },
    { ...goal, xp: 100 },
    { ...goal, target: -1 },
    { ...goal, target: 721 },
    { ...goal, zone: "Nowhere/Test" },
    { action: "award", achievement: "quiz" },
    { action: "level", level: 2 },
  ])
    assert.equal((await post(input)).status, 400);
  assert.equal((await post({ ...goal, zone: "a".repeat(2048) })).status, 413);
  assert.equal((await post(goal)).status, 200);
  assert.equal((await post(goal)).status, 429);
});
test("server-confirmed awards reach the bell, planner, achievements and personal dashboard", async () => {
  await db.exec(`reset role;insert into study_sessions(user_id,started_at,ended_at,state,elapsed_ms,target_minutes)
 values('${user.id}',now()-interval '10 minutes',now(),'finished',600000,10)`);
  const snapshot = JSON.parse((await request(url, { cookie })).html);
  assert.equal(snapshot.zone, "Asia/Kolkata");
  assert.equal(snapshot.goal.done, 10);
  assert.equal(snapshot.xp.total, 60);
  const first = JSON.parse((await post(claim)).html);
  assert.deepEqual(
    first
      .filter((n) => n.fresh)
      .map((n) => n.kind)
      .sort(),
    ["achievement", "goal"],
  );
  assert.ok(JSON.parse((await post(claim)).html).every((n) => !n.fresh));
  for (const path of ["/achievements", "/dashboard", "/planner"]) {
    const { html, status } = await request(path, { cookie });
    assert.equal(status, 200);
    assert.match(html, /timed min/);
    assert.ok(!html.includes(process.env.SUPABASE_SERVICE_ROLE_KEY));
    assert.ok(!html.includes(other));
    if (path === "/planner") assert.match(html, /Set daily goal/);
    else {
      assert.match(html, /First study session/);
      assert.match(html, /Progress to level 2/);
    }
  }
  assert.doesNotMatch(
    (await request("/dashboard?preview=1", { cookie })).html,
    /Progress to level 2/,
  );
});
test("unavailable rewards keep private SQL errors out of the UI", async () => {
  fail = true;
  const res = await request(url, { cookie });
  assert.equal(res.status, 502);
  assert.doesNotMatch(res.html, /private SQL detail/);
  assert.match((await request("/achievements", { cookie })).html, /Progress is unavailable/);
});
