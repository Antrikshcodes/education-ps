import { verifyPlanner } from "./planner-policies.mjs";
import { verifyFlashcards } from "./flashcard-policies.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

test("private PDF migration restricts objects, text and pipeline writes across two accounts", async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  const a = crypto.randomUUID(),
    b = crypto.randomUUID(),
    id = crypto.randomUUID();
  const path = a + "/" + id + "/source.pdf";
  const rows = async (sql) => (await db.query(sql)).rows;
  const denied = (sql) => assert.rejects(rows(sql), { code: "42501" });
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role bypassrls;
    create schema auth;
    create schema storage;
    grant usage on schema auth,storage to anon,authenticated,service_role;
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
    $$;
    create table auth.users(id uuid primary key,raw_user_meta_data jsonb);
    insert into auth.users values ('${a}',null),('${b}',null);
    create table storage.buckets(id text primary key, name text, public boolean,file_size_limit bigint,allowed_mime_types text[]);
    create table storage.objects(bucket_id text,name text);
    alter table storage.objects enable row level security;
    grant select,insert,update,delete on storage.objects to authenticated,anon,service_role;
    create policy existing_permissive on storage.objects for all using(true) with check(true);
  `);
  const legacy = crypto.randomUUID();
  for (const name of [
    "20261218000100_learning_foundation",
    "20261219000100_profiles_and_study_records",
    "20261219000200_private_pdf_library",
    "20261219000300_study_notes",
    "20261219000400_document_tutor",
    "20261219000500_quiz_assessment",
    "20261219000600_flashcard_decks",
    "20261219000700_spaced_repetition",
    "20261219000800_study_plans",
    "20261219000900_study_timer",
    "20261219001000_planner_writes",
    "20261219001100_planner_context",
  ]) {
    if (name === "20261219000600_flashcard_decks") {
      await db.exec(`
        insert into public.documents(id,user_id,title,original_filename,file_type,file_size,storage_path,status,extracted_text,page_count)
          values ('${legacy}','${a}','Legacy','old.pdf','application/pdf',123,'${a}/${legacy}/source.pdf','ready','Old',1);
        insert into public.flashcards(user_id,document_id,front,back,review_at) values
          ('${a}','${legacy}','A','Alpha','2099-01-01T00:00:00Z'),
          ('${a}','${legacy}','B','Beta',null);`);
    }
    await db.exec(readFileSync("supabase/migrations/" + name + ".sql", "utf8"));
  }
  await t.test(
    "upgrading preserves legacy cards, their owner and future review times",
    async () => {
      assert.deepEqual(
        await rows(`select d.title,c.front,c.back,c.review_at<=now() as due,
        c.review_at='2099-01-01T00:00:00Z' as scheduled
        from flashcards c join flashcard_decks d on c.deck_id=d.id
        where d.user_id='${a}' and d.document_id='${legacy}' order by c.front`),
        [
          { title: "Legacy", front: "A", back: "Alpha", due: false, scheduled: true },
          { title: "Legacy", front: "B", back: "Beta", due: true, scheduled: false },
        ],
      );
      await db.exec(`delete from public.documents where id='${legacy}'`);
      assert.deepEqual(await rows("select id from flashcard_decks"), []);
      assert.deepEqual(await rows("select id from flashcards"), []);
    },
  );
  assert.deepEqual(
    await rows(
      "select public,file_size_limit::int,allowed_mime_types from storage.buckets where id='learnova-documents'",
    ),
    [{ public: false, file_size_limit: 20971520, allowed_mime_types: ["application/pdf"] }],
  );
  await db.exec(`set role service_role;
    insert into public.documents(id,user_id,title,original_filename,file_type,file_size,storage_path,status,extracted_text,page_count)
      values ('${id}','${a}','Notes','n.pdf','application/pdf',123,'${path}','ready','Private',1);
    insert into storage.objects values ('learnova-documents','${path}'),('learnova-documents','${a}/wrong.pdf'),('other','existing');
    insert into quiz_sessions(user_id,document_id,title,total_questions,document_title,settings,assessment,answers)
      values ('${a}','${id}','Practice',5,'Notes','{}','[1,2,3,4,5]','[null,null,null,null,null]');
    reset role; set role authenticated; set request.jwt.claim.sub = '${a}';`);
  await t.test("flashcard ownership, atomic storage, due queue and all four ratings", () =>
    verifyFlashcards(db, a, b, id),
  );
  await t.test("private calendar, atomic conflict detection and timer persistence", () =>
    verifyPlanner(db, a, b),
  );
  const summary = "select title,score,percentage from quiz_sessions";
  assert.deepEqual(await rows(summary), [{ title: "Practice", score: null, percentage: null }]);
  await denied("select assessment from quiz_sessions");
  await denied("select answers from quiz_sessions");
  await denied("update quiz_sessions set score=5");
  await denied("delete from quiz_sessions");
  await denied("insert into quiz_sessions(title) values ('fake')");
  await denied("delete from quiz_usage");
  const quiz = async () => (await rows("select public.claim_quiz_generation() as ok"))[0].ok;
  for (let i = 0; i < 5; i++) assert.equal(await quiz(), true);
  assert.equal(await quiz(), false);
  await db.exec("reset role;set role service_role");
  await assert.rejects(
    rows(
      `insert into quiz_sessions(user_id,document_id,title,total_questions) values ('${b}','${id}','bad',5)`,
    ),
    { code: "23503" },
  );
  const submit =
    "update quiz_sessions set score=4, submitted_at=now(), revision=1 where revision=0 and submitted_at is null returning id";
  assert.equal((await rows(submit)).length, 1);
  assert.equal((await rows(submit)).length, 0);
  await db.exec("reset role;set role authenticated");
  assert.deepEqual(await rows(summary), [{ title: "Practice", score: 4, percentage: 80 }]);
  const files = "select name from storage.objects where bucket_id='learnova-documents'";
  assert.deepEqual(await rows(files), [{ name: path }]);
  assert.deepEqual(await rows("select extracted_text from documents"), [
    { extracted_text: "Private" },
  ]);
  await rows("update documents set progress=50");
  await denied("update documents set extracted_text='fake'");
  await denied("update documents set storage_path='wrong'");
  await denied("delete from documents");
  await denied("insert into documents(title) values ('bypass')");
  await denied(`insert into storage.objects values ('learnova-documents','${a}/direct.pdf')`);
  assert.deepEqual(
    await rows("delete from storage.objects where bucket_id='learnova-documents' returning name"),
    [],
  );
  assert.deepEqual(
    await rows(
      "update storage.objects set name='other' where bucket_id='learnova-documents' returning name",
    ),
    [],
  );
  const claim = async () => (await rows("select public.claim_notes_generation() as ok"))[0].ok;
  for (let i = 0; i < 5; i++) assert.equal(await claim(), true);
  assert.equal(await claim(), false);
  await denied("delete from notes_generation_limits");
  await rows(
    `insert into study_notes(document_id,style,content) values ('${id}','exam','private')`,
  );
  await assert.rejects(
    rows(`insert into study_notes(document_id,style,content) values ('${id}','other','bad')`),
    { code: "23514" },
  );
  assert.deepEqual(await rows("select style from study_notes"), [{ style: "exam" }]);
  const ask = async () => (await rows("select public.claim_tutor_question() as ok"))[0].ok;
  for (let i = 0; i < 20; i++) assert.equal(await ask(), true);
  assert.equal(await ask(), false);
  await denied("delete from tutor_usage");
  const turn = (session = "null", previous = "null", sources = "[]") =>
    `select public.save_tutor_turn('${id}',${session},${previous},'Explain  this page','An answer','${sources}') as chat`;
  const [{ chat }] = await rows(turn("null", "null", '[{"page":1,"quote":"Private"}]'));
  const session = "'" + chat + "'";
  const transcript = "select id,role,sources from chat_messages order by created_at";
  const pair = await rows(transcript);
  assert.deepEqual(
    pair.map((m) => m.role),
    ["user", "assistant"],
  );
  assert.deepEqual(pair[1].sources, [{ page: 1, quote: "Private" }]);
  assert.deepEqual(await rows("select title from chat_sessions"), [{ title: "Explain this page" }]);
  await assert.rejects(rows(turn(session)), { code: "PT409" });
  await assert.rejects(rows(turn(session, "'" + pair[1].id + "'", "{}")), { code: "23514" });
  assert.equal((await rows(transcript)).length, 2);
  const before = (await rows("select updated_at::text from chat_sessions"))[0].updated_at;
  await rows(turn(session, "'" + pair[1].id + "'"));
  assert.equal((await rows(transcript)).length, 4);
  assert.notEqual((await rows("select updated_at::text from chat_sessions"))[0].updated_at, before);
  await db.exec(`set request.jwt.claim.sub = '${b}'`);
  assert.equal(await quiz(), true);
  assert.deepEqual(await rows(summary), []);
  assert.deepEqual(await rows(files), []);
  assert.equal(await ask(), true);
  assert.deepEqual(await rows(transcript), []);
  assert.deepEqual(await rows("select id from chat_sessions"), []);
  await denied(turn(session));
  await denied(turn());
  assert.equal(await claim(), true);
  assert.deepEqual(await rows("select content from study_notes"), []);
  assert.deepEqual(await rows("update study_notes set style='concise' returning id"), []);
  assert.deepEqual(await rows("delete from study_notes returning id"), []);
  await denied(
    `insert into study_notes(user_id,document_id,content) values ('${a}','${id}','bad')`,
  );
  await assert.rejects(
    rows(`insert into study_notes(document_id,content) values ('${id}','bad')`),
    { code: "23503" },
  );
  assert.deepEqual(await rows("select extracted_text from documents"), []);
  assert.deepEqual(await rows("update documents set progress=1 returning id"), []);
  await db.exec("reset role;set role anon;set request.jwt.claim.sub='';");
  assert.deepEqual(await rows(files), []);
  await denied("select * from documents");
  await denied("select * from study_notes");
  await denied("select public.claim_notes_generation()");
  await denied("select public.claim_tutor_question()");
  await denied("select public.claim_quiz_generation()");
  await denied(summary);
  await denied(turn());
  assert.deepEqual(await rows("select name from storage.objects"), [{ name: "existing" }]);
});
