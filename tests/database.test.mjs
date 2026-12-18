import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

test("profile provisioning and ownership policies on every table", async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  const alice = "00000000-0000-4000-8000-000000000001";
  const bob = "00000000-0000-4000-8000-000000000002";
  const run = async (sql) => (await db.query(sql)).rows;
  const as = (id) =>
    db.exec(`reset role; set role authenticated; set request.jwt.claim.sub = '${id}';`);
  const denied = (sql, code = "42501") => assert.rejects(run(sql), { code });

  // Only the Supabase auth namespace and API roles are simulated.
  await db.exec(`
    create role anon;
    create role authenticated;
    create schema auth;
    grant usage on schema auth to authenticated;
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
    $$;
    create table auth.users (id uuid primary key, raw_user_meta_data jsonb);
    insert into auth.users values ('${alice}', '{"display_name":"Alice"}');
  `);
  await db.exec(readFileSync("supabase/migrations/20261218000100_learning_foundation.sql", "utf8"));
  await db.exec(`insert into auth.users values ('${bob}', null);`);
  await as(alice);
  assert.deepEqual(await run("select display_name from profiles"), [{ display_name: "Alice" }]);
  await run("update profiles set display_name = 'Ada'");
  await denied("update profiles set created_at = now()");
  await denied("delete from profiles");
  await denied("insert into profiles (id,display_name) values (gen_random_uuid(),'X')");
  const [{ id: doc }] = await run(
    `insert into documents(title,storage_path) values ('Math','${alice}/a.pdf') returning id`,
  );
  const [{ id: quiz }] = await run(
    `insert into quizzes(document_id,title,questions) values ('${doc}','Q','[]') returning id`,
  );
  await db.exec(`
    insert into notes(document_id,content) values ('${doc}','study');
    insert into tutor_messages(document_id,role,content) values ('${doc}','user','help');
    insert into quiz_attempts(quiz_id,score) values ('${quiz}',80);
    insert into flashcards(document_id,front,back) values ('${doc}','Q','A');
    insert into study_tasks(document_id,title) values ('${doc}','read');
    insert into study_sessions(document_id) values ('${doc}');
  `);
  const records = [
    "documents",
    "notes",
    "tutor_messages",
    "quizzes",
    "quiz_attempts",
    "flashcards",
    "study_tasks",
    "study_sessions",
  ];
  for (const table of records) assert.equal((await run(`select id from ${table}`)).length, 1);
  await denied(`update study_tasks set user_id = '${bob}', document_id = null`);
  await denied("update documents set progress = 101", "23514");

  await as(bob);
  assert.deepEqual(await run("select display_name from profiles"), [{ display_name: "Student" }]);
  assert.deepEqual(
    await run(`update profiles set display_name='X' where id='${alice}' returning id`),
    [],
  );
  for (const table of records) {
    assert.deepEqual(await run(`select * from ${table}`), []);
    assert.deepEqual(await run(`update ${table} set updated_at=now() returning id`), []);
    assert.deepEqual(await run(`delete from ${table} returning id`), []);
  }
  await denied(`insert into study_tasks(user_id,title) values ('${alice}','other')`);
  await denied(`insert into notes(document_id,content) values ('${doc}','other')`, "23503");
  await denied(`insert into quiz_attempts(quiz_id,score) values ('${quiz}',50)`, "23503");
  await db.exec("reset role; set role anon;");
  for (const table of ["profiles", ...records]) await denied(`select * from ${table}`);
  await db.exec(`reset role; delete from auth.users where id = '${alice}';`);
  assert.deepEqual(await run("select id from profiles"), [{ id: bob }]);
  for (const table of records) assert.deepEqual(await run(`select * from ${table}`), []);
});
