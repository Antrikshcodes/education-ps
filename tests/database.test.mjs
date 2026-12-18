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
  // Seed the old schema before upgrading to prove that existing records survive.
  await as(alice);
  const [{ id: doc }] = await run(
    `insert into documents(title,storage_path) values ('Math','${alice}/a.pdf') returning id`,
  );
  await db.exec(`
    insert into notes(document_id,content) values ('${doc}','study');
    insert into tutor_messages(document_id,role,content) values ('${doc}','user','help');
    reset role;
  `);
  await db.exec(
    readFileSync("supabase/migrations/20261219000100_profiles_and_study_records.sql", "utf8"),
  );
  await db.exec(`insert into auth.users values ('${bob}', '{"full_name":"Bob"}');`);
  await as(alice);
  assert.deepEqual(await run("select full_name from profiles"), [{ full_name: "Alice" }]);
  await run("update profiles set full_name='Ada', avatar_url='https://example.invalid/avatar.png'");
  assert.deepEqual(await run("select full_name from profiles"), [{ full_name: "Ada" }]);
  await denied("update profiles set created_at = now()");
  await denied("update profiles set avatar_url='javascript:void(0)'", "23514");
  await denied("delete from profiles");
  await denied("insert into profiles (id,full_name) values (gen_random_uuid(),'X')");
  assert.deepEqual(await run("select original_filename from documents"), [
    { original_filename: "a.pdf" },
  ]);
  assert.deepEqual(await run("select content from study_notes"), [{ content: "study" }]);
  const [{ session_id: chat, content }] = await run("select session_id,content from chat_messages");
  assert.equal(content, "help");
  await run(
    `insert into chat_messages(session_id,role,content) values ('${chat}','assistant','answer')`,
  );
  assert.equal(
    (await run("delete from chat_messages where content='answer' returning id")).length,
    1,
  );
  await run(
    `insert into quiz_sessions(document_id,title,total_questions,score) values ('${doc}','Math',5,4)`,
  );
  await run(
    `insert into topic_progress(document_id,topic_name) values ('${doc}','Linear algebra')`,
  );
  await denied("update topic_progress set mastery_score=101", "23514");
  await denied("update quiz_sessions set score=6", "23514");
  await denied("update documents set file_size=-1", "23514");
  await denied("update documents set status='unknown'", "23514");
  const [{ id: quiz }] = await run(
    `insert into quizzes(document_id,title,questions) values ('${doc}','Q','[]') returning id`,
  );
  await db.exec(`
    insert into quiz_attempts(quiz_id,score) values ('${quiz}',80);
    insert into flashcards(document_id,front,back) values ('${doc}','Q','A');
    insert into study_tasks(document_id,title) values ('${doc}','read');
    insert into study_sessions(document_id) values ('${doc}');
  `);
  const records = [
    "documents",
    "study_notes",
    "chat_sessions",
    "chat_messages",
    "quiz_sessions",
    "topic_progress",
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
  assert.deepEqual(await run("select full_name from profiles"), [{ full_name: "Bob" }]);
  assert.deepEqual(
    await run(`update profiles set full_name='X' where id='${alice}' returning id`),
    [],
  );
  for (const table of records) {
    assert.deepEqual(await run(`select * from ${table}`), []);
    assert.deepEqual(await run(`update ${table} set id=id returning id`), []);
    assert.deepEqual(await run(`delete from ${table} returning id`), []);
  }
  await denied(`insert into study_tasks(user_id,title) values ('${alice}','other')`);
  await denied(`insert into study_notes(document_id,content) values ('${doc}','other')`, "23503");
  await denied(`insert into quiz_attempts(quiz_id,score) values ('${quiz}',50)`, "23503");
  await denied(
    `insert into chat_messages(session_id,role,content) values ('${chat}','user','test')`,
  );
  await denied(`insert into chat_sessions(document_id) values ('${doc}')`, "23503");
  await denied(`insert into topic_progress(document_id,topic_name) values ('${doc}','X')`, "23503");
  await denied(
    `insert into quiz_sessions(document_id,title,total_questions) values ('${doc}','X',1)`,
    "23503",
  );
  for (const table of records) await denied(`insert into ${table}(user_id) values ('${alice}')`);
  const [{ id: second }] =
    await run(`insert into documents(title,storage_path,original_filename,file_size)
    values ('Biology','${bob}/b.pdf','b.pdf',150) returning id`);
  const [{ id: secondChat }] = await run(
    `insert into chat_sessions(document_id) values ('${second}') returning id`,
  );
  await run(
    `insert into chat_messages(session_id,role,content) values ('${secondChat}','user','hello')`,
  );
  await denied(`update chat_messages set session_id='${chat}'`);
  await denied(`update chat_sessions set document_id='${doc}'`, "23503");
  await run("delete from documents");
  assert.deepEqual(await run("select * from chat_messages"), []);
  assert.deepEqual(await run("select * from chat_sessions"), []);
  await db.exec("reset role; set role anon;");
  for (const table of ["profiles", ...records]) await denied(`select * from ${table}`);
  await db.exec(`reset role; delete from auth.users where id = '${alice}';`);
  assert.deepEqual(await run("select id from profiles"), [{ id: bob }]);
  for (const table of records) assert.deepEqual(await run(`select * from ${table}`), []);
});
