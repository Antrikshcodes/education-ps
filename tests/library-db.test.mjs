import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { setupSupabase } from "./postgres.mjs";

test("search and reading markers follow ownership across the complete migration chain", async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  const [a, b, id, other, failed] = Array.from({ length: 5 }, () => crypto.randomUUID());
  await setupSupabase(db, a, b);
  for (const f of readdirSync("supabase/migrations").sort())
    await db.exec(readFileSync("supabase/migrations/" + f, "utf8"));
  await db.exec(`insert into documents(id,user_id,title,original_filename,storage_path,status,page_count,extracted_text) values
 ('${id}','${a}','Quantum mechanics','Physics 100%.pdf','${a}/a','ready',500,'private'),
 ('${failed}','${a}','Archive','Archive.pdf','${a}/b','failed',null,null),
 ('${other}','${b}','Quantum optics','Other.pdf','${b}/c','ready',3,'other');
 set role authenticated;set request.jwt.claim.sub='${a}'`);
  const find = async (q) => (await db.query("select * from search_documents($1)", [q])).rows;
  const mark = async (doc, n) =>
    (await db.query("select mark_pdf_read($1,$2) as p", [doc, n])).rows[0].p;
  for (const term of ["QUANTUM", "physics", "%"])
    assert.deepEqual(await find(term), [{ id, title: "Quantum mechanics", status: "ready" }]);
  for (const term of ["", "_", "*", "x".repeat(81)]) assert.deepEqual(await find(term), []);
  for (const [doc, n] of [
    [other, 1],
    [failed, 1],
    [id, 0],
    [id, 501],
  ])
    assert.equal(await mark(doc, n), null);
  assert.equal(await mark(id, 1), 1);
  assert.equal(await mark(id, 499), 99);
  assert.deepEqual((await db.query("select reading_page from documents where id=$1", [id])).rows, [
    { reading_page: 500 },
  ]);
  assert.equal(await mark(id, 500), 100);
  assert.deepEqual((await db.query("select * from xp_transactions")).rows, []);
  await db.exec(`set request.jwt.claim.sub='${b}'`);
  assert.equal(await mark(id, 1), null);
  assert.deepEqual(await find("mechanics"), []);
  await db.exec("set role anon");
  await assert.rejects(mark(id, 2), { code: "42501" });
  await assert.rejects(find("Physics"), { code: "42501" });
});
