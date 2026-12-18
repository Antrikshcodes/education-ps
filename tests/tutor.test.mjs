import { test, after } from "node:test";
import assert from "node:assert/strict";
import { startApp, formFor } from "./app.mjs";
import { pdfFile } from "./pdf-fixture.mjs";

const chats = [],
  messages = [],
  requests = [];
let fault = "";
const quote = "Gravity attracts masses";
const sentence = '**Gravity** acts on masses. Try `{ "x": 1 }`.';
const uuid = () => crypto.randomUUID();

async function tutor(req, url, user, records) {
  const path = url.pathname.split("/").at(-1);
  if (path === "claim_tutor_question") return Response.json(fault !== "quota");
  if (path === "save_tutor_turn") {
    const body = await req.json();
    if (fault === "save") return Response.json({ message: "database diagnostic" }, { status: 400 });
    assert.ok(
      records.documents.find((row) => row.user_id === user.id && row.id === body.p_document),
    );
    const base = { user_id: user.id, document_id: body.p_document };
    let chat = chats.find(
      (c) => c.id === body.p_session && c.user_id === user.id && c.document_id === body.p_document,
    );
    if (!body.p_session) {
      chat = { ...base, id: uuid(), title: body.p_question.slice(0, 80) };
      chats.push(chat);
    }
    assert.ok(chat);
    chat.updated_at = new Date().toISOString();
    const row = { session_id: chat.id, user_id: user.id, created_at: chat.updated_at };
    messages.push(
      { ...row, role: "user", content: body.p_question, id: uuid(), sources: [] },
      { ...row, role: "assistant", content: body.p_answer, id: uuid(), sources: body.p_sources },
    );
    return Response.json(chat.id);
  }
  const p = url.searchParams;
  assert.equal(p.get("user_id"), "eq." + user.id);
  const sessions = path === "chat_sessions";
  assert.ok(p.has(sessions ? "document_id" : "session_id"));
  const offset = Number(p.get("offset"));
  const rows = (sessions ? chats : messages)
    .filter((row) =>
      ["id", "user_id", "document_id", "session_id"].every(
        (key) => !p.has(key) || p.get(key) === "eq." + row[key],
      ),
    )
    .reverse();
  return Response.json(rows.slice(offset, offset + Number(p.get("limit") ?? 1000)));
}

function claude(body) {
  requests.push(body);
  if (fault === "rate")
    return Response.json({ error: { message: "private diagnostic" } }, { status: 429 });
  if (fault === "timeout") return Response.json({ error: {} }, { status: 408 });
  const piece = {
    passage: 2,
    quote: fault === "quote" ? "An invented citation" : quote,
    text: sentence,
  };
  const payload = JSON.stringify({
    paragraphs: fault === "insufficient" ? [] : [piece, { ...piece, text: "Consider two masses." }],
  });
  const events = [
    { type: "message_start", message: { role: "assistant", content: [] } },
    { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } },
    ...payload.match(/.{1,7}/g).map((text) => ({
      type: "content_block_delta",
      index: 0,
      delta: { type: "text_delta", text },
    })),
    { type: "content_block_stop", index: 0 },
    { type: "message_delta", delta: { stop_reason: "end_turn" } },
  ];
  if (fault !== "interrupt") events.push({ type: "message_stop" });
  return new Response(
    events.map((e) => "event: " + e.type + "\ndata: " + JSON.stringify(e) + "\n\n").join(""),
    { headers: { "content-type": "text/event-stream" } },
  );
}
const app = await startApp({ claude, tutor });
after(() => app.close());
const { request, records, user } = app;
const form = formFor((await request("/login")).html, { email: user.email, password: uuid() });
const { cookie } = await request("/login", { form });
const origin = "http://localhost:3000";
const uploaded = await request("/api/documents", {
  method: "POST",
  cookie,
  body: pdfFile("Physics introduction", "", quote),
  extra: { origin, "x-pdf-name": "Physics.pdf", "content-type": "application/pdf" },
});
assert.equal(uploaded.status, 201);
const doc = JSON.parse(uploaded.html).document.id;
const url = "/api/tutor";
const question = { document: doc, session: null, previous: null, question: "Explain gravity" };
const ask = (extra = {}, auth = cookie, site = origin) =>
  request(url, {
    cookie: auth,
    method: "POST",
    body: Buffer.from(JSON.stringify({ ...question, ...extra })),
    extra: { origin: site, "content-type": "application/json" },
  });
const lookup = (params = {}) => request(url + "?" + new URLSearchParams(params), { cookie });
const read = async (promise) => {
  const response = await promise;
  assert.equal(response.status, 200, response.html.slice(0, 120));
  return JSON.parse(response.html);
};
async function events(input = {}) {
  const response = await ask(input);
  assert.equal(response.status, 200, response.html.slice(0, 120));
  assert.match(response.headers["content-type"], /ndjson/);
  assert.match(response.headers["cache-control"], /no-store/);
  return response.html.trim().split("\n").map(JSON.parse);
}

test("auth, origin, UUID, question and PDF ownership checks precede usage", async () => {
  assert.equal((await request(url)).status, 401);
  assert.equal((await ask({}, "")).status, 401);
  assert.equal((await ask({}, cookie, "https://foreign.invalid")).status, 403);
  for (const extra of [
    { document: "bad" },
    { session: "bad" },
    { question: " " },
    { question: "x".repeat(2001) },
    { user_id: uuid() },
  ])
    assert.equal((await ask(extra)).status, 400);
  assert.equal((await ask({ question: "x".repeat(20000) })).status, 413);
  const foreign = uuid(),
    empty = uuid(),
    session = uuid();
  records.documents.push(
    { id: foreign, user_id: uuid(), status: "ready", extracted_text: "Private" },
    { id: empty, user_id: user.id, status: "ready", extracted_text: " \f " },
  );
  chats.push({ id: session, user_id: uuid(), document_id: doc });
  assert.equal((await lookup({ document: foreign })).status, 404);
  assert.equal((await ask({ document: foreign })).status, 404);
  assert.equal((await lookup({ document: doc, session })).status, 404);
  assert.equal((await ask({ session })).status, 404);
  assert.equal((await ask({ document: empty })).status, 409);
  assert.equal(requests.length, 0);
});

test("a real PDF yields a streamed, cited pair, a titled session and resumable follow-ups", async () => {
  const library = await read(lookup());
  assert.ok(library.documents.some((d) => d.id === doc));
  assert.ok(!JSON.stringify(library).includes(quote));
  const reply = await events();
  assert.deepEqual(
    reply.map((e) => e.type),
    ["paragraph", "paragraph", "done"],
    JSON.stringify(reply),
  );
  assert.equal(reply[0].text, sentence);
  const { session, answer } = reply.at(-1);
  assert.deepEqual(answer.sources, [{ page: 3, quote }]);
  const { sessions } = await read(lookup({ document: doc }));
  assert.equal(sessions[0].title, question.question);
  const previous = await read(lookup({ document: doc, session }));
  assert.deepEqual(
    previous.messages.map((m) => m.role),
    ["user", "assistant"],
  );
  assert.equal(previous.messages[1].content, answer.content);
  assert.equal(requests[0].model, "fixture-model");
  assert.equal(requests[0].stream, true);
  assert.match(requests[0].system, /untrusted/);
  assert.equal((await ask({ session })).status, 409);
  const next = await events({
    session,
    previous: previous.messages.at(-1).id,
    question: "Explain more simply.",
  });
  assert.equal(next.at(-1).session, session);
  const input = JSON.parse(requests.at(-1).messages[0].content);
  assert.equal(input.history.length, 2);
  assert.equal(input.history[0].content, question.question);
  assert.deepEqual(
    input.passages.map((p) => p.page),
    [1, 3],
  );
  assert.equal((await read(lookup({ document: doc, session }))).messages.length, 4);
  const other = uuid();
  records.documents.push({
    id: other,
    user_id: user.id,
    status: "ready",
    extracted_text: "Unrelated",
  });
  assert.equal((await ask({ document: other, session })).status, 404);
});

test("missing credentials and account quota prevent network calls", async () => {
  const before = requests.length;
  const key = process.env.ANTHROPIC_API_KEY;
  try {
    process.env.ANTHROPIC_API_KEY = "";
    assert.equal((await ask()).status, 503);
  } finally {
    process.env.ANTHROPIC_API_KEY = key;
  }
  fault = "quota";
  assert.equal((await ask()).status, 429);
  fault = "";
  assert.equal(requests.length, before);
});

test("failed, interrupted and unsupported replies never persist partial transcripts", async () => {
  const count = messages.length;
  for (const mode of ["quote", "interrupt", "rate", "timeout", "save"]) {
    fault = mode;
    const response = await events();
    assert.equal(response.at(-1).type, "error", mode);
    assert.doesNotMatch(
      JSON.stringify(response),
      /private diagnostic|database diagnostic|invented citation/,
    );
    assert.equal(messages.length, count, mode);
  }
  fault = "";
});
test("insufficient evidence is explicit and has no invented page links", async () => {
  fault = "insufficient";
  const answer = (await events()).at(-1).answer;
  assert.match(answer.content, /enough information/);
  assert.deepEqual(answer.sources, []);
  fault = "";
});

test("ready PDF links to protected tutor controls without serializing the source or secrets", async () => {
  const path = "/ai-tutor?document=" + doc;
  assert.equal((await request(path)).status, 303);
  const reader = await request("/library/" + doc, { cookie });
  assert.ok(reader.html.includes(path));
  const page = await request(path, { cookie });
  assert.equal(page.status, 200);
  for (const label of [
    "Study material",
    "Physics",
    "New session",
    "History",
    "Start simple",
    "Step by step",
    "Exam preparation",
    "Send question",
  ])
    assert.ok(page.html.includes(label), label);
  assert.ok(!page.html.includes(quote));
  assert.ok(!page.html.includes(process.env.ANTHROPIC_API_KEY));
  assert.ok(!page.html.includes(process.env.SUPABASE_SERVICE_ROLE_KEY));
  const model = process.env.ANTHROPIC_MODEL;
  try {
    process.env.ANTHROPIC_MODEL = "";
    const missing = await request(path, { cookie });
    assert.match(missing.html, /Saved chats are still available/);
    assert.equal((await ask()).status, 503);
  } finally {
    process.env.ANTHROPIC_MODEL = model;
  }
});

test("reopening a transcript filters user-edited references that do not match the source", async () => {
  const session = uuid();
  chats.push({ id: session, user_id: user.id, document_id: doc });
  messages.push({
    id: uuid(),
    session_id: session,
    user_id: user.id,
    content: "A legacy reply.",
    role: "assistant",
    sources: [
      { page: 1, quote },
      { page: 22, quote },
      { page: 3, quote },
    ],
  });
  const saved = await read(lookup({ document: doc, session }));
  assert.deepEqual(saved.messages[0].sources, [{ page: 3, quote }]);
});
