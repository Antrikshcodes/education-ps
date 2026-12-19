import { test, after } from "node:test";
import assert from "node:assert/strict";
import { startApp, formFor, modelResponse } from "./app.mjs";
import { pdfFile } from "./pdf-fixture.mjs";

const quote = "A triangle has three sides";
const uuid = () => crypto.randomUUID();
let fault = "",
  calls = 0;
const app = await startApp({
  gemini: async (payload) => {
    calls++;
    assert.match(payload.systemInstruction.parts[0].text, /untrusted/);
    const source = JSON.parse(payload.contents[0].parts[0].text);
    assert.equal(source.passages[0].text, quote);
    assert.deepEqual(Object.keys(source.passages[0]), ["id", "text"]);
    const fields =
      payload.generationConfig.responseJsonSchema.properties.questions.items.properties;
    assert.deepEqual(fields.difficulty.enum, ["medium"]);
    assert.deepEqual(fields.type.enum, ["mcq", "boolean"]);
    if (fault === "rate")
      return Response.json({ error: { message: "private diagnostic" } }, { status: 429 });
    const questions = Array.from({ length: 5 }, (_, i) => ({
      text: "Shape question " + i,
      topic: i < 3 ? "Geometry" : "Shapes",
      difficulty: "medium",
      type: i % 2 ? "boolean" : "mcq",
      options: i % 2 ? [] : ["Three", "Two", "Four", "Six"],
      correct: i % 2 ? false : 0,
      explanation: "Private solution " + i,
      passage: 1,
      quote: fault === "quote" ? "A made up quote" : quote,
    }));
    const text = fault === "bad" ? "{" : JSON.stringify({ questions });
    return modelResponse(text);
  },
});
after(() => app.close());
const { request, user, records } = app;
const form = formFor((await request("/login")).html, { email: user.email, password: uuid() });
const { cookie } = await request("/login", { form });
const origin = "http://localhost:3000",
  url = "/api/quizzes";
const upload = await request("/api/documents", {
  cookie,
  method: "POST",
  body: pdfFile(quote),
  extra: { origin, "content-type": "application/pdf", "x-pdf-name": "Shapes.pdf" },
});
assert.equal(upload.status, 201);
const document = JSON.parse(upload.html).document.id;
const settings = {
  count: 5,
  difficulty: "medium",
  type: "mixed",
  focus: "entire",
  topic: "",
  feedback: false,
  shuffleQuestions: false,
  shuffleOptions: false,
};
const generate = { action: "generate", adultDemo: true, document, settings };
const post = (data, auth = cookie, site = origin) =>
  request(url, {
    method: "POST",
    cookie: auth,
    body: Buffer.from(JSON.stringify(data)),
    extra: { origin: site, "content-type": "application/json" },
  });
const get = (id) => request(url + "?id=" + id, { cookie });
const read = async (promise) => {
  const res = await promise;
  assert.equal(res.status, 200, res.html.slice(0, 140));
  return JSON.parse(res.html);
};

test("require login, same origin, genuine ownership and strict quiz settings", async () => {
  assert.equal((await post({ ...generate, adultDemo: undefined })).status, 400);
  assert.equal((await post(generate, "")).status, 401);
  assert.equal((await request(url)).status, 401);
  assert.equal((await post(generate, cookie, "https://outside.invalid")).status, 403);
  assert.equal((await post({ ...generate, settings: { ...settings, count: 21 } })).status, 400);
  const foreign = uuid(),
    id = uuid();
  records.documents.push({ id: foreign, user_id: uuid(), status: "ready", extracted_text: quote });
  records.quizzes.push({ id, user_id: uuid() });
  assert.equal((await post({ ...generate, document: foreign })).status, 404);
  assert.equal((await get(id)).status, 404);
  for (const action of ["save", "submit"])
    assert.equal(
      (await post({ action, id, revision: 0, answers: Array(5).fill(null) })).status,
      404,
    );
  assert.equal((await post({ action: "retake", id })).status, 404);
  assert.equal(calls, 0);
});

test("generate, resume, submit only once, inspect the score, and retake without Gemini", async () => {
  const { id } = await read(post(generate));
  const attempt = await read(get(id));
  assert.equal(attempt.questions.length, 5);
  assert.doesNotMatch(JSON.stringify(attempt), /Private solution|"correct"|three sides/);
  const answers = [0, false, 1, null, null];
  const save = { id, action: "save", revision: 0, answers };
  assert.equal((await post({ ...save, answers: [0, 1, 1, null, null] })).status, 400);
  assert.equal((await post({ ...save, score: 5 })).status, 400);
  assert.equal(
    (await post({ action: "check", id, revision: 0, index: 1, answer: false })).status,
    409,
  );
  await read(post(save));
  assert.deepEqual((await read(get(id))).answers, answers);
  assert.equal((await post(save)).status, 409);
  const submit = { ...save, action: "submit", revision: 1 };
  const result = await read(post(submit));
  assert.equal(result.score, 2);
  assert.equal(result.percentage, 40);
  assert.equal(result.evaluation.incorrect, 1);
  assert.equal(result.evaluation.unanswered, 2);
  assert.equal(result.feedback[1].correct, false);
  assert.equal(result.feedback[1].page, 1);
  assert.equal((await post(submit)).status, 409);
  assert.deepEqual(await read(get(id)), result);
  const before = calls;
  const retake = await read(post({ action: "retake", id }));
  assert.notEqual(retake.id, id);
  const next = await read(get(retake.id));
  assert.deepEqual(next.answers, Array(5).fill(null));
  assert.equal(next.evaluation, null);
  assert.equal(calls, before);
});

test("immediate feedback locks only checked items and shuffled choices preserve the key", async () => {
  const { id } = await read(
    post({
      ...generate,
      settings: { ...settings, feedback: true, shuffleOptions: true, shuffleQuestions: true },
    }),
  );
  const quiz = await read(get(id));
  const index = quiz.questions.findIndex((q) => q.type === "mcq");
  const answer = quiz.questions[index].options.indexOf("Three");
  const body = { id, action: "check", index, revision: 0, answer };
  const next = await read(post(body));
  assert.equal(next.feedback.filter(Boolean).length, 1);
  assert.equal(next.feedback[index].correct, answer);
  assert.equal((await post({ ...body, revision: 1 })).status, 409);
  const submit = { id, action: "submit", revision: 1, answers: next.answers };
  assert.equal((await post({ ...submit, answers: Array(5).fill(null) })).status, 409);
  assert.equal((await read(post(submit))).score, 1);
});

test("missing credentials, usage limits, provider errors and invalid evidence cannot persist a quiz", async () => {
  const count = records.quizzes.length;
  const key = process.env.GEMINI_API_KEY;
  try {
    process.env.GEMINI_API_KEY = "";
    assert.equal((await post(generate)).status, 503);
  } finally {
    process.env.GEMINI_API_KEY = key;
  }
  records.limited = true;
  assert.equal((await post(generate)).status, 429);
  records.limited = false;
  fault = "rate";
  const rate = await post(generate);
  assert.equal(rate.status, 429);
  assert.doesNotMatch(rate.html, /private diagnostic/);
  for (fault of ["bad", "quote"]) {
    const before = calls;
    assert.equal((await post(generate)).status, 422);
    assert.equal(calls - before, 2);
  }
  fault = "";
  assert.equal(records.quizzes.length, count);
});

test("protected runner withholds keys in HTML and RSC, then results and personal dashboard reflect the submission", async () => {
  const { id } = await read(post(generate));
  const path = "/quizzes/" + id;
  assert.equal((await request(path)).status, 303);
  const reader = await request("/library/" + document, { cookie });
  assert.ok(reader.html.includes("/quizzes?document=" + document));
  const history = await request("/quizzes?document=" + document, { cookie });
  assert.equal(history.status, 200);
  for (const text of [
    "Create a quiz",
    "Difficulty",
    "Exam preparation",
    "True or false",
    "Shuffle questions",
    "Specific topic",
    "Resume",
    path,
  ])
    assert.ok(history.html.includes(text), text);
  const runner = await request(path, { cookie });
  assert.equal(runner.status, 200);
  assert.match(runner.html, /Shape question 0/);
  assert.match(runner.html, /Submit quiz/);
  for (const page of [history, runner]) {
    assert.doesNotMatch(page.html, /Private solution|three sides/);
    assert.ok(!page.html.includes(process.env.GEMINI_API_KEY));
    assert.ok(!page.html.includes(process.env.SUPABASE_SERVICE_ROLE_KEY));
  }
  await read(post({ id, action: "submit", answers: [0, false, 0, false, 0], revision: 0 }));
  const results = await request(path, { cookie });
  assert.equal(results.status, 200);
  for (const label of [
    "Quiz results",
    "Performance by topic",
    "Private solution 0",
    "Retake quiz",
    "Review answers",
    "/library/" + document + "?page=1",
  ])
    assert.ok(results.html.includes(label), label);
  const dashboard = await request("/dashboard", { cookie });
  for (const label of ["Latest Quiz Score", "100%", "Recent quizzes", path])
    assert.ok(dashboard.html.includes(label), label);
  assert.doesNotMatch(dashboard.html, /Private solution/);
});
