import { test, after } from "node:test";
import assert from "node:assert/strict";
import { startApp, formFor } from "./app.mjs";
import { pdfFile } from "./pdf-fixture.mjs";

const app = await startApp();
after(() => app.close());
const {
  request,
  user,
  records,
  documents: { files, history, faults },
} = app;
const form = formFor((await request("/login")).html, {
  email: user.email,
  password: crypto.randomUUID(),
});
const { cookie } = await request("/login", { form });
const origin = "http://localhost:3000";
const pdf = pdfFile("First private page", "Second private page");
function upload(body = pdf, extra = {}, session = cookie) {
  return request("/api/documents", {
    method: "POST",
    cookie: session,
    body,
    extra: {
      origin,
      "x-pdf-name": "Study%20notes.pdf",
      "content-type": "application/pdf",
      ...extra,
    },
  });
}
const remove = (id, session = cookie) =>
  request("/api/documents/" + id, { method: "DELETE", cookie: session, extra: { origin } });
function result(response) {
  assert.equal(response.status, 201, response.html.slice(0, 200));
  return JSON.parse(response.html).document;
}

test("upload requires a session, same origin and safe PDF metadata and bytes", async () => {
  assert.equal((await upload(pdf, {}, "")).status, 401);
  assert.equal((await upload(pdf, { origin: "https://outside.invalid" })).status, 403);
  for (const [body, extra] of [
    [Buffer.alloc(0), {}],
    [Buffer.from("not a PDF"), {}],
    [Buffer.from("%PDF-1.7\ntruncated"), {}],
    [pdf, { "x-pdf-name": "file.txt" }],
    [pdf, { "x-pdf-name": "..%2Ffile.pdf" }],
    [pdf, { "content-type": "text/plain" }],
    [pdf, { "x-pdf-name": "bad%00file.pdf" }],
  ])
    assert.equal((await upload(body, extra)).status, 400);
  assert.equal((await upload(Buffer.alloc(20 * 1024 * 1024 + 1))).status, 413);
  assert.equal(files.size, 0);
  assert.equal(records.documents.length, 0);
});

test("real PDF bytes pass through the production route, worker, library, dashboard and deletion", async () => {
  const item = result(await upload());
  assert.equal(item.status, "ready");
  assert.equal(item.page_count, 2);
  assert.equal(item.file_size, pdf.length);
  assert.equal(item.original_filename, "Study notes.pdf");
  assert.ok(!("extracted_text" in item));
  assert.deepEqual(history, ["pending", "processing", "ready"]);
  const path = "learnova-documents/" + user.id + "/" + item.id + "/source.pdf";
  assert.deepEqual(files.get(path), pdf);
  assert.equal(records.documents[0].extracted_text, "First private page\fSecond private page");
  const list = await request("/library", { cookie });
  assert.match(list.html, /Study notes.pdf/);
  assert.doesNotMatch(list.html, /First private page/);
  assert.ok(!list.html.includes(process.env.SUPABASE_SERVICE_ROLE_KEY));
  const dashboard = await request("/dashboard", { cookie });
  assert.match(dashboard.html, /Study notes/);
  assert.match(dashboard.html, /1 document/);
  const detail = "/library/" + item.id;
  assert.match((await request(detail, { cookie })).html, /First private page/);
  assert.match((await request(detail + "?page=2", { cookie })).html, /Second private page/);
  assert.equal((await request(detail)).status, 303);
  const url = "/api/documents/" + item.id;
  assert.equal((await request(url)).status, 401);
  assert.equal((await remove(item.id, "")).status, 401);
  const signed = await request(url, { cookie });
  assert.equal(signed.status, 303);
  assert.match(signed.location, /object\/sign/);
  assert.match(signed.headers["cache-control"], /no-store/);
  assert.equal((await remove(item.id)).status, 204);
  assert.equal(files.size, 0);
  assert.equal(records.documents.length, 0);
});

test("other owners and substituted paths cannot be downloaded or deleted", async () => {
  const id = crypto.randomUUID();
  records.documents.push({
    id,
    user_id: crypto.randomUUID(),
    storage_path: "other/path",
    extracted_text: "never show me",
  });
  assert.equal((await remove(id)).status, 404);
  assert.equal((await request("/api/documents/" + id, { cookie })).status, 404);
  assert.doesNotMatch((await request("/library/" + id, { cookie })).html, /never show me/);
  records.documents[0].user_id = user.id;
  assert.equal((await remove(id)).status, 409);
  records.documents = [];
});

test("private files survive extraction failure, including textless and malformed PDFs", async () => {
  for (const [bytes, reason] of [
    [pdfFile(""), /No selectable text/],
    [Buffer.from("%PDF-1.7\nbroken\n%%EOF"), /could not be read/],
  ]) {
    const item = result(await upload(bytes));
    assert.equal(item.status, "failed");
    assert.match(item.processing_error, reason);
    assert.equal(files.size, 1);
    assert.equal((await remove(item.id)).status, 204);
  }
});

test("storage rollback, failed extraction save and retryable deletion", async () => {
  faults.upload = true;
  assert.equal((await upload()).status, 502);
  assert.equal(records.documents.length, 0);
  faults.upload = false;
  faults.finalize = true;
  assert.equal((await upload()).status, 502);
  faults.finalize = false;
  const item = records.documents[0];
  assert.equal(item.status, "failed");
  faults.remove = true;
  assert.equal((await remove(item.id)).status, 502);
  assert.equal(files.size, 1);
  faults.remove = false;
  faults.dbDelete = true;
  assert.equal((await remove(item.id)).status, 502);
  assert.equal(files.size, 0);
  assert.equal(records.documents.length, 1);
  faults.dbDelete = false;
  assert.equal((await remove(item.id)).status, 204);
  assert.equal(records.documents.length, 0);
});

test("the exact 20 MiB boundary uploads and preserves every byte", async () => {
  const size = 20 * 1024 * 1024;
  // Pad between the final object and the xref, keeping every offset valid.
  const source = pdf.toString();
  const offset = source.indexOf("xref\n");
  const trailer = source.slice(offset);
  const newOffset = size - trailer.length - (String(size).length - String(offset).length);
  const large = Buffer.concat([
    pdf.subarray(0, offset),
    Buffer.alloc(newOffset - offset, 32),
    Buffer.from(trailer.replace("startxref\n" + offset, "startxref\n" + newOffset)),
  ]);
  assert.equal(large.length, size);
  const item = result(await upload(large));
  assert.equal(item.status, "ready");
  assert.equal(item.file_size, size);
  assert.ok(
    files.get("learnova-documents/" + user.id + "/" + item.id + "/source.pdf").equals(large),
  );
  assert.equal((await remove(item.id)).status, 204);
});

test("the page limit is enforced without discarding the uploaded PDF", async () => {
  const item = result(await upload(pdfFile(...Array(501).fill("Page"))));
  assert.equal(item.status, "failed");
  assert.equal(item.page_count, 501);
  assert.match(item.processing_error, /500 pages/);
  assert.equal((await remove(item.id)).status, 204);
});

test("a failed processing transition retains a removable private entry", async () => {
  faults.start = true;
  try {
    const item = result(await upload());
    assert.equal(item.status, "failed");
    assert.match(item.processing_error, /start extraction/);
    assert.equal(files.size, 1);
    assert.equal((await remove(item.id)).status, 204);
  } finally {
    faults.start = false;
  }
});
test("private PDF search, explicit reading completion and dashboard resume", async () => {
  const { id } = result(await upload(pdf, { "x-pdf-name": "Workshop.pdf" }));
  const foreign = crypto.randomUUID();
  records.documents.push({
    id: foreign,
    user_id: crypto.randomUUID(),
    title: "Workshop hidden",
    status: "ready",
    page_count: 2,
  });
  const query = (target, body, session = cookie, site = origin) =>
    request("/api/documents/" + target, {
      method: target === "search" ? "POST" : "PATCH",
      cookie: session,
      body: Buffer.from(JSON.stringify(body)),
      extra: { origin: site, "content-type": "application/json" },
    });
  for (const [target, body] of [
    ["search", { query: "Workshop" }],
    [id, { page: 1 }],
  ]) {
    assert.equal((await query(target, body, "")).status, 401);
    assert.equal((await query(target, body, cookie, "https://outside.invalid")).status, 403);
    assert.equal((await query(target, { ...body, user_id: foreign })).status, 400);
  }
  const hits = await query("search", { query: "workshop" });
  assert.deepEqual(JSON.parse(hits.html), {
    documents: [{ id, title: "Workshop", status: "ready" }],
  });
  assert.match(hits.headers["cache-control"], /no-store/);
  assert.equal((await query(foreign, { page: 1 })).status, 404);
  assert.equal((await query(id, { page: 3 })).status, 404);
  assert.equal((await query(id, { page: 0 })).status, 400);
  const detail = await request("/library/" + id, { cookie });
  assert.match(detail.html, /Mark read through page/);
  assert.equal(JSON.parse((await query(id, { page: 1 })).html).progress, 50);
  assert.ok((await request("/dashboard", { cookie })).html.includes("/library/" + id + "?page=2"));
  assert.equal(JSON.parse((await query(id, { page: 2 })).html).progress, 100);
  assert.ok(!(await request("/dashboard", { cookie })).html.includes("/library/" + id + "?page=2"));
  assert.equal((await remove(id)).status, 204);
});
