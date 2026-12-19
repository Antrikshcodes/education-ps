import test, { after } from "node:test";
import assert from "node:assert/strict";
import { startApp, formFor, modelResponse } from "./app.mjs";
import { pdfFile } from "./pdf-fixture.mjs";

const quote = "Heat flows from hot to cold.";
const decks = [],
  stored = [];
const uuid = () => crypto.randomUUID();
let fault = "",
  calls = 0;
async function gemini(payload) {
  calls++;
  assert.match(payload.systemInstruction.parts[0].text, /untrusted/);
  const { passages, prior } = JSON.parse(payload.contents[0].parts[0].text);
  assert.equal(passages[0].text, quote);
  assert.deepEqual(Object.keys(passages[0]), ["id", "text"]);
  const fields = payload.generationConfig.responseJsonSchema.properties.cards.items.properties;
  assert.deepEqual(fields.kind.enum, ["question"]);
  assert.deepEqual(fields.difficulty.enum, ["medium"]);
  if (fault === "rate")
    return Response.json({ error: { message: "secret diagnostic" } }, { status: 429 });
  const count = Number(payload.systemInstruction.parts[0].text.match(/exactly (\d+)/)[1]);
  const cards = Array.from({ length: count }, (_, i) => ({
    front: "Heat transfer " + (prior.length + i),
    back: "Answer " + i,
    kind: "question",
    difficulty: "medium",
    topic: "Heat",
    passage: 1,
    quote: fault === "quote" ? "made up evidence" : quote,
  }));
  return modelResponse(fault === "malformed" ? "{" : JSON.stringify({ cards }));
}
async function flashcards(req, url, user) {
  const name = url.pathname.split("/").at(-1);
  const body = req.body ? await req.json() : {};
  if (name === "claim_flashcard_generation") return Response.json(fault !== "limit");
  if (name === "save_flashcard_deck") {
    assert.equal(body.p_owner, user.id);
    decks.push({
      id: body.p_id,
      document_id: body.p_document,
      document: "Thermal physics",
      title: body.p_title,
      total: body.p_cards.length,
      mastered: 0,
      studied: 0,
      due: body.p_cards.length,
      created_at: new Date().toISOString(),
      next_review: new Date().toISOString(),
    });
    for (const item of body.p_cards)
      stored.push({
        ...item,
        deck_id: body.p_id,
        document_id: body.p_document,
        review_count: 0,
        source_page: item.page,
        source_quote: item.quote,
        card_type: item.kind,
        review_at: new Date().toISOString(),
        stage: "new",
      });
    return Response.json(body.p_id);
  }
  if (name === "flashcard_overview") return Response.json({ today: 0, decks });
  if (name === "flashcard_queue")
    return Response.json(
      stored.filter(
        (c) => (!body.p_deck || body.p_deck === c.deck_id) && (body.p_browse || !c.review_count),
      ),
    );
  if (name === "rate_flashcard") {
    const card = stored.find((c) => c.id === body.p_card && c.deck_id === body.p_deck);
    if (!card) return Response.json({ code: "42501", message: "private" }, { status: 403 });
    if (body.p_expected !== card.review_count)
      return Response.json({ code: "PT409", message: "stale" }, { status: 409 });
    card.review_count++;
    return Response.json({
      next: new Date().toISOString(),
      stage: "learning",
      interval: 1,
      reviews: 1,
    });
  }
  assert.equal(name, "flashcard_decks");
  assert.equal(url.searchParams.get("user_id"), "eq." + user.id);
  const i = decks.findIndex((d) => "eq." + d.id === url.searchParams.get("id"));
  if (i < 0) return Response.json([]);
  const deck = decks[i];
  if (req.method === "PATCH") deck.title = body.title;
  if (req.method === "DELETE") decks.splice(i, 1);
  return Response.json([{ id: deck.id }]);
}
const app = await startApp({ gemini, flashcards });
after(() => app.close());
const { request, user, records } = app;
const form = formFor((await request("/login")).html, { email: user.email, password: uuid() });
const { cookie } = await request("/login", { form });
const origin = "http://localhost:3000",
  url = "/api/flashcards";
const upload = await request("/api/documents", {
  cookie,
  method: "POST",
  body: pdfFile("", quote),
  extra: { origin, "x-pdf-name": "Thermal.pdf", "content-type": "application/pdf" },
});
assert.equal(upload.status, 201);
const document = JSON.parse(upload.html).document.id;
const settings = { count: 10, kind: "question", difficulty: "medium", focus: "entire", topic: "" };
const generate = { action: "generate", adultDemo: true, document, settings };
const post = (data, auth = cookie, site = origin) =>
  request(url, {
    method: "POST",
    cookie: auth,
    body: Buffer.from(JSON.stringify(data)),
    extra: { origin: site, "content-type": "application/json" },
  });
const read = async (promise) => {
  const res = await promise;
  assert.equal(res.status, 200, res.html.slice(0, 140));
  return JSON.parse(res.html);
};

test("flashcards require ownership, strict input and an authenticated same-origin request", async () => {
  assert.equal((await request(url)).status, 401);
  assert.equal((await post({ ...generate, adultDemo: undefined })).status, 400);
  assert.equal((await post(generate, "")).status, 401);
  assert.equal((await post(generate, cookie, "https://foreign.invalid")).status, 403);
  const foreign = uuid();
  records.documents.push({
    id: foreign,
    user_id: uuid(),
    status: "ready",
    extracted_text: "Foreign",
  });
  assert.equal((await post({ ...generate, document: foreign })).status, 404);
  assert.equal((await post({ ...generate, user_id: uuid() })).status, 400);
  assert.equal((await request(url + "?deck=" + foreign, { cookie })).status, 404);
  assert.equal((await post({ action: "delete", deck: foreign })).status, 404);
  assert.equal(calls, 0);
});

test("50 cards use three batches, checked page numbers and tamper-resistant preview before save", async () => {
  const before = calls;
  const result = await read(post({ ...generate, settings: { ...settings, count: 50 } }));
  assert.equal(calls - before, 3);
  assert.equal(result.preview.cards.length, 50);
  assert.equal(result.preview.cards[0].page, 2);
  assert.equal(new Set(result.preview.cards.map((c) => c.front)).size, 50);
  assert.equal(decks.length, 0);
  const save = { action: "save", ...result, title: "Heat transfer" };
  const modified = structuredClone(save);
  modified.preview.cards[0].back = "A fabricated statement";
  assert.equal((await post(modified)).status, 400);
  const { id } = await read(post(save));
  assert.equal(id, result.preview.id);
  assert.equal((await read(request(url, { cookie }))).decks[0].total, 50);
  await read(post({ action: "rename", deck: id, title: "Thermal physics" }));
  assert.equal(decks[0].title, "Thermal physics");
  const due = await read(request(url + "?deck=due", { cookie }));
  assert.equal(due.cards.length, 50);
  const rate = { action: "rate", deck: id, card: due.cards[0].id, rating: "good", expected: 0 };
  assert.equal((await post({ ...rate, deck: uuid() })).status, 404);
  assert.equal((await post({ ...rate, review_at: "tomorrow" })).status, 400);
  assert.equal((await read(post(rate))).reviews, 1);
  assert.equal((await post(rate)).status, 409);
  assert.equal((await read(request(url + "?deck=" + id, { cookie }))).cards.length, 49);
  assert.equal(
    (await read(request(url + "?deck=" + id + "&browse=1", { cookie }))).cards.length,
    50,
  );
});

test("missing key, quota, provider failure and invalid generations save nothing", async () => {
  const size = decks.length;
  const key = process.env.GEMINI_API_KEY;
  try {
    process.env.GEMINI_API_KEY = "";
    assert.equal((await post(generate)).status, 503);
  } finally {
    process.env.GEMINI_API_KEY = key;
  }
  for (fault of ["limit", "rate", "quote", "malformed"]) {
    const before = calls;
    const result = await post(generate);
    assert.equal(result.status, ["limit", "rate"].includes(fault) ? 429 : 422);
    assert.doesNotMatch(result.html, /secret diagnostic/);
    assert.equal(calls - before, fault === "limit" ? 0 : fault === "rate" ? 1 : 2);
  }
  fault = "";
  assert.equal(decks.length, size);
});

test("protected reader, dashboard, library, due sessions and read-only browsing render saved data", async () => {
  const result = await read(post(generate));
  const { id } = await read(post({ action: "save", ...result, title: "Quick revision" }));
  const path = "/flashcards/" + id;
  for (const page of [path, "/flashcards/due"]) {
    const signedOut = await request(page);
    assert.equal(signedOut.status, 303);
    assert.equal(signedOut.location, "/login?next=" + encodeURIComponent(page));
  }
  async function page(url) {
    const res = await request(url, { cookie });
    assert.equal(res.status, 200);
    const html = res.html
      .replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, "")
      .replaceAll("<!-- -->", "");
    assert.ok(!html.includes(process.env.SUPABASE_SERVICE_ROLE_KEY));
    assert.ok(!html.includes(process.env.GEMINI_API_KEY));
    return html;
  }
  assert.ok((await page("/library/" + document)).includes("/flashcards?document=" + document));
  const library = await page("/flashcards?document=" + document);
  for (const word of [
    "Quick revision",
    "Generate flashcards",
    "Specific topic or chapter",
    "Most due",
    "Search decks or PDFs",
    path,
  ])
    assert.ok(library.includes(word), word);
  assert.ok(!library.includes(quote));
  const home = await page("/dashboard");
  assert.ok(home.includes("Review due cards"));
  assert.ok(home.includes("cards · ") && home.includes("mastered"));
  const session = await page(path);
  for (const word of [
    "Quick revision",
    "Heat transfer 0",
    "Reveal answer",
    "Again",
    "Hard",
    "Good",
    "Easy",
    "1 of 10",
  ])
    assert.ok(session.includes(word), word);
  assert.ok((await page("/flashcards/due")).includes("Due today"));
  await read(
    post({
      action: "rate",
      deck: id,
      card: result.preview.cards[0].id,
      rating: "easy",
      expected: 0,
    }),
  );
  const resume = await page(path);
  assert.ok(resume.includes("1 of 9"));
  assert.ok(!resume.includes("Heat transfer 0"));
  const browse = await page(path + "?browse=1");
  assert.ok(browse.includes("Browse mode") && browse.includes("Heat transfer 0"));
  assert.ok(!browse.includes("I understood"));
  await read(post({ action: "delete", deck: id }));
  assert.equal((await request(url + "?deck=" + id, { cookie })).status, 404);
  assert.ok(!(await page("/flashcards")).includes("Quick revision"));
});
