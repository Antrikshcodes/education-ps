import { test, after } from "node:test";
import assert from "node:assert/strict";
import { startApp, formFor, modelResponse } from "./app.mjs";
import { pdfFile } from "./pdf-fixture.mjs";

const quote = "A graph has vertices and edges";
const topic = {
  title: "Graphs",
  explanation: quote,
  subtopics: [],
  definitions: [quote],
  concepts: ["Vertices and edges"],
  examples: [],
  source: { page: 2, quote },
};
const guide = {
  title: "Graph basics",
  overview: quote,
  topics: [topic],
  takeaways: [quote],
  shortQuestions: [],
  longQuestions: [],
  revisionSummary: quote,
  gaps: [],
};
const calls = [];
let fault = "";
const app = await startApp({
  gemini: async (payload) => {
    calls.push(payload);
    assert.doesNotMatch(
      JSON.stringify(payload.generationConfig.responseJsonSchema),
      /"maxItems"|"maxLength"/,
    );
    const input = JSON.parse(payload.contents[0].parts[0].text);
    if (fault === "timeout")
      return Response.json({ error: { message: "timeout" } }, { status: 408 });
    if (fault === "rate")
      return Response.json({ error: { message: "sensitive diagnostic" } }, { status: 429 });
    let answer = guide;
    if (input.part) {
      const { page, text } = input.pages[0];
      answer = { evidence: [{ page, quote: text.slice(0, quote.length), point: "Evidence" }] };
    } else if (payload.systemInstruction.parts[0].text.includes("pen-and-paper")) {
      answer = {
        ...guide,
        shortQuestions: ["Define a graph."],
        longQuestions: ["Describe its components."],
      };
    }
    if (fault === "quote")
      answer = { ...guide, topics: [{ ...topic, source: { page: 1, quote } }] };
    if (fault === "invalid") answer = { title: "No topics" };
    const text =
      fault === "repair"
        ? "{"
        : JSON.stringify(input.part ? answer : { guide: fault === "insufficient" ? null : answer });
    if (fault === "repair") fault = "";
    return modelResponse(
      text,
      fault === "blocked" ? "SAFETY" : fault === "truncated" ? "MAX_TOKENS" : "STOP",
    );
  },
});
after(() => app.close());
const { request, records, user } = app;
const form = formFor((await request("/login")).html, {
  email: user.email,
  password: crypto.randomUUID(),
});
const { cookie } = await request("/login", { form });
const origin = "http://localhost:3000";
const upload = await request("/api/documents", {
  method: "POST",
  cookie,
  body: pdfFile("Discrete mathematics", quote),
  extra: { origin, "x-pdf-name": "Graphs.pdf", "content-type": "application/pdf" },
});
assert.equal(upload.status, 201);
const { id } = JSON.parse(upload.html).document;
const endpoint = (doc) => "/api/documents/" + doc + "/notes";
const url = endpoint(id);
const generate = { action: "generate", adultDemo: true, style: "concise" };
const save = { action: "save", style: "concise", notes: guide };
const post = (body, doc = id, auth = cookie, site = origin) =>
  request(endpoint(doc), {
    cookie: auth,
    method: "POST",
    body: Buffer.from(JSON.stringify(body)),
    extra: { origin: site, "content-type": "application/json" },
  });
const read = async (response) => {
  const result = await response;
  assert.equal(result.status, 200, result.html.slice(0, 250));
  return JSON.parse(result.html);
};

test("only the signed-in owner of a ready PDF can request notes", async () => {
  assert.equal((await post({ ...generate, adultDemo: undefined })).status, 400);
  assert.equal((await post(generate, id, "")).status, 401);
  assert.equal((await request(url)).status, 401);
  assert.equal((await post(generate, id, cookie, "https://outside.invalid")).status, 403);
  assert.equal((await post(generate, "invalid")).status, 400);
  assert.equal((await post({ ...generate, style: "invent" })).status, 400);
  assert.equal((await post({ ...generate, text: "override" })).status, 400);
  assert.equal((await post({ value: "a".repeat(140000) })).status, 413);
  const foreign = crypto.randomUUID(),
    pending = crypto.randomUUID();
  records.documents.push(
    { id: foreign, user_id: crypto.randomUUID(), status: "ready", extracted_text: "Secret" },
    { id: pending, user_id: user.id, status: "processing" },
  );
  for (const body of [generate, save]) assert.equal((await post(body, foreign)).status, 404);
  assert.equal((await request(endpoint(foreign), { cookie })).status, 404);
  assert.equal((await post(generate, pending)).status, 409);
  assert.equal(calls.length, 0);
});

test("document links to the protected notes workspace and all styles render without leaking source or key", async () => {
  const path = "/library/" + id + "/notes";
  assert.match((await request("/library/" + id, { cookie })).html, new RegExp(path));
  assert.equal((await request(path)).status, 303);
  const page = await request(path, { cookie });
  assert.equal(page.status, 200);
  for (const label of [
    "Generate notes",
    "Exam preparation",
    "Concise",
    "Detailed",
    "Beginner-friendly",
    "Saved notes",
  ])
    assert.ok(page.html.includes(label), label);
  assert.ok(!page.html.includes(process.env.GEMINI_API_KEY));
  assert.ok(!page.html.includes(quote));
});

test("Gemini receives only the owned source with style-specific instructions and structured output", async () => {
  for (const [style, hint] of Object.entries({
    concise: "short summary",
    detailed: "comprehensively",
    exam: "pen-and-paper",
    beginner: "jargon",
  })) {
    const draft = await read(post({ ...generate, style }));
    assert.equal(draft.style, style);
    assert.deepEqual(draft.notes.topics, [topic]);
    const last = calls.at(-1);
    assert.ok(last.systemInstruction.parts[0].text.includes(hint));
    assert.equal(JSON.parse(last.contents[0].parts[0].text).pages[1].text, quote);
  }
  assert.equal(records.notes.length, 0);
});

test("save, regenerate and reopen independent versions, including when generation is unavailable", async () => {
  const { version } = await read(post(save));
  const next = await read(post({ ...generate, style: "exam" }));
  await read(post({ action: "save", ...next }));
  const { versions } = await read(request(url, { cookie }));
  assert.deepEqual(
    versions.map((v) => v.style),
    ["exam", "concise"],
  );
  assert.ok(!("content" in versions[0]));
  const key = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = "";
  try {
    assert.deepEqual(await read(request(url + "?note=" + version.id, { cookie })), {
      style: "concise",
      notes: guide,
    });
    const result = await post(generate);
    assert.equal(result.status, 503);
    assert.match(result.html, /AI generation is unavailable/);
    assert.doesNotMatch(result.html, /GEMINI_API_KEY|GEMINI_MODEL/);
  } finally {
    process.env.GEMINI_API_KEY = key;
  }
  const other = { ...records.notes[0], id: crypto.randomUUID(), user_id: crypto.randomUUID() };
  records.notes.push(other);
  assert.equal((await request(url + "?note=" + other.id, { cookie })).status, 404);
});

test("reject bad schema, duplicate topics, wrong quotes, and malformed Gemini results without saving", async () => {
  const count = records.notes.length;
  assert.equal((await post({ ...save, notes: {} })).status, 400);
  assert.equal((await post({ ...save, notes: { ...guide, topics: [topic, topic] } })).status, 422);
  assert.equal((await post({ ...save, style: "exam" })).status, 422);
  for (const mode of ["invalid", "quote"]) {
    fault = mode;
    const before = calls.length;
    assert.equal((await post(generate)).status, 422);
    assert.equal(calls.length - before, 2);
  }
  fault = "repair";
  assert.deepEqual((await read(post(generate))).notes, guide);
  assert.equal(records.notes.length, count);
});
test("blocked and truncated candidates cannot be used even if the JSON looks valid", async () => {
  const count = records.notes.length;
  for (fault of ["blocked", "truncated"]) {
    const before = calls.length;
    assert.equal((await post(generate)).status, 422);
    assert.equal(calls.length - before, fault === "blocked" ? 1 : 2);
  }
  fault = "";
  assert.equal(records.notes.length, count);
});
test("insufficient evidence and timeouts leave no saved draft", async () => {
  const count = records.notes.length;
  fault = "insufficient";
  const result = await post(generate);
  assert.equal(result.status, 422);
  assert.match(result.html, /enough information/);
  fault = "timeout";
  assert.equal((await post(generate)).status, 504);
  assert.equal(records.notes.length, count);
  fault = "";
});
test("enforce account quota before calling Gemini and redact provider errors", async () => {
  const before = calls.length;
  records.limited = true;
  assert.equal((await post(generate)).status, 429);
  assert.equal(calls.length, before);
  records.limited = false;
  fault = "rate";
  const result = await post(generate);
  assert.equal(result.status, 429);
  assert.doesNotMatch(result.html, /sensitive diagnostic/);
  fault = "";
});

test("long PDFs use ordered evidence synthesis and over-limit text never reaches Gemini", async () => {
  const long = crypto.randomUUID();
  const row = {
    id: long,
    user_id: user.id,
    title: "Long",
    status: "ready",
    extracted_text: "A".repeat(24000) + "\f" + quote,
  };
  records.documents.push(row);
  const before = calls.length;
  await read(post(generate, long));
  assert.equal(calls.length - before, 3);
  const input = JSON.parse(calls.at(-1).contents[0].parts[0].text);
  assert.deepEqual(
    input.summaries.map((s) => s.evidence[0].page),
    [1, 2],
  );
  assert.equal(input.pages, undefined);
  row.extracted_text = "B".repeat(192001);
  assert.equal((await post(generate, long)).status, 413);
  assert.equal(calls.length - before, 3);
});
