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
  for (const name of [
    "20261218000100_learning_foundation",
    "20261219000100_profiles_and_study_records",
    "20261219000200_private_pdf_library",
  ]) {
    await db.exec(readFileSync("supabase/migrations/" + name + ".sql", "utf8"));
  }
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
    reset role; set role authenticated; set request.jwt.claim.sub = '${a}';`);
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
  await db.exec(`set request.jwt.claim.sub = '${b}'`);
  assert.deepEqual(await rows(files), []);
  assert.deepEqual(await rows("select extracted_text from documents"), []);
  assert.deepEqual(await rows("update documents set progress=1 returning id"), []);
  await db.exec("reset role;set role anon;set request.jwt.claim.sub='';");
  assert.deepEqual(await rows(files), []);
  await denied("select * from documents");
  assert.deepEqual(await rows("select name from storage.objects"), [{ name: "existing" }]);
});
