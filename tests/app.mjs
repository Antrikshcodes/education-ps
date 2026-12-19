import { quizService } from "./quiz-service.mjs";
import { documentService } from "./document-service.mjs";
import { once } from "node:events";
import { IncomingMessage, ServerResponse } from "node:http";
import { Duplex } from "node:stream";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";

export function modelResponse(text, finishReason = "STOP") {
  return Response.json({
    candidates: [{ content: { role: "model", parts: [{ text }] }, finishReason }],
  });
}

// Run the production Next.js handler, including Proxy and Server Actions,
// without listening on a port or connecting to a real Supabase project.
export async function startApp({ gemini, tutor, flashcards, planner, analytics, rewards } = {}) {
  process.env.NODE_ENV = "production";
  process.env.NEXT_TELEMETRY_DISABLED = "1";
  process.env.SITE_URL = "http://localhost:3000";
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://fixture.invalid";
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_" + randomUUID();
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "";
  const user = { id: randomUUID(), email: "reader@example.invalid", user_metadata: {} };
  const issued = new Set();
  const session = () => ({
    access_token: randomUUID(),
    refresh_token: randomUUID(),
    expires_in: 3600,
    token_type: "bearer",
    user,
  });
  const calls = [];
  const records = { documents: [], avatar: null, unavailable: false };
  process.env.SUPABASE_SERVICE_ROLE_KEY = "sb_secret_" + randomUUID();
  const documents = documentService(records, user, issued, process.env.SUPABASE_SERVICE_ROLE_KEY);
  const quizzes = quizService(records, user, issued);
  const notes = [];
  records.notes = notes;
  process.env.GEMINI_API_KEY = gemini ? randomUUID() : "";
  process.env.GEMINI_MODEL = gemini ? "fixture-model" : "";
  const original = globalThis.fetch;
  globalThis.fetch = async (input, options) => {
    const req = new Request(input, options);
    const url = new URL(req.url);
    if (gemini && url.origin === "https://generativelanguage.googleapis.com") {
      const method = tutor ? "streamGenerateContent" : "generateContent";
      assert.equal(url.pathname, "/v1/models/fixture-model:" + method);
      if (tutor) assert.equal(url.searchParams.get("alt"), "sse");
      assert.ok(!url.searchParams.has("key"));
      assert.ok(req.headers.get("x-goog-api-key") === process.env.GEMINI_API_KEY);
      const payload = await req.json();
      assert.equal(payload.generationConfig.responseMimeType, "application/json");
      assert.equal(payload.generationConfig.responseJsonSchema.type, "object");
      assert.ok(payload.generationConfig.maxOutputTokens > 0);
      assert.equal(payload.contents.length, 1);
      return gemini(payload);
    }
    assert.equal(url.origin, "https://fixture.invalid");
    calls.push(url.pathname);
    if (url.pathname === "/rest/v1/documents" || url.pathname.startsWith("/storage/"))
      return documents.handle(req, url);
    if (url.pathname === "/rest/v1/quiz_sessions") return quizzes(req, url);
    if (planner && url.pathname === "/rest/v1/rpc/planner_change") {
      assert.ok(req.headers.get("apikey") === process.env.SUPABASE_SERVICE_ROLE_KEY);
      return planner(req, "planner_change", user);
    }
    if (flashcards && url.pathname === "/rest/v1/rpc/save_flashcard_deck") {
      assert.ok(req.headers.get("apikey") === process.env.SUPABASE_SERVICE_ROLE_KEY);
      return flashcards(req, url, user);
    }
    if (url.pathname.startsWith("/rest/")) {
      assert.ok(issued.has(req.headers.get("authorization")));
      assert.equal(req.headers.get("apikey"), process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
    }
    if (
      /^\/rest\/v1\/rpc\/(learning_rewards|claim_reward_notifications|set_learning_goal)$/.test(
        url.pathname,
      )
    ) {
      if (rewards) return rewards(req, url.pathname.split("/").at(-1), user);
      return Response.json({ error: "No rewards fixture" }, { status: 503 });
    }
    if (url.pathname === "/rest/v1/rpc/search_documents") {
      const { p_query } = await req.json();
      return Response.json(
        records.documents
          .filter(
            (row) =>
              row.user_id === user.id &&
              [row.title, row.original_filename].some((v) =>
                v?.toLowerCase().includes(p_query.toLowerCase()),
              ),
          )
          .slice(0, 8)
          .map(({ id, title, status }) => ({ id, title, status })),
      );
    }
    if (url.pathname === "/rest/v1/rpc/mark_pdf_read") {
      const { p_document, p_page } = await req.json();
      const pdf = records.documents.find(
        (row) => row.user_id === user.id && row.id === p_document && row.status === "ready",
      );
      if (!pdf || p_page > pdf.page_count) return Response.json(null);
      pdf.progress = Math.max(1, Math.floor((100 * p_page) / pdf.page_count));
      pdf.reading_page = Math.min(p_page + 1, pdf.page_count);
      return Response.json(pdf.progress);
    }
    if (url.pathname === "/rest/v1/rpc/learning_analytics") {
      const { p_range } = await req.json();
      if (analytics) return analytics(p_range, user);
      const today = new Date().toISOString().slice(0, 10);
      const start =
        p_range === "all"
          ? null
          : new Date(Date.parse(today) - (Number(p_range) - 1) * 86400000)
              .toISOString()
              .slice(0, 10);
      return Response.json({
        zone: "UTC",
        today,
        start,
        days: [],
        topics: [],
        performance: [],
        decks: [],
      });
    }
    if (planner && /^\/rest\/v1\/rpc\/(planner_|claim_planner)/.test(url.pathname))
      return planner(req, url.pathname.split("/").at(-1), user);
    if (url.pathname === "/rest/v1/rpc/planner_snapshot")
      return Response.json({
        now: new Date().toISOString(),
        revision: 0,
        plans: [],
        tasks: [],
        sessions: [],
      });
    if (flashcards && url.pathname.includes("flashcard")) return flashcards(req, url, user);
    if (url.pathname === "/rest/v1/rpc/flashcard_overview")
      return Response.json({ today: 0, decks: [] });
    if (tutor && /^\/rest\/v1\/(chat_|rpc\/(claim_tutor|save_tutor))/.test(url.pathname))
      return tutor(req, url, user, records);
    const json = (body, status = 200) => Response.json(body, { status });
    switch (url.pathname) {
      case "/rest/v1/rpc/claim_quiz_generation":
      case "/rest/v1/rpc/claim_notes_generation":
        return json(!records.limited);
      case "/rest/v1/study_notes": {
        const params = url.searchParams;
        const project = (row) =>
          Object.fromEntries(
            params
              .get("select")
              .split(",")
              .map((key) => [key, row[key]]),
          );
        if (req.method === "POST") {
          const row = await req.json();
          assert.equal(row.user_id, user.id);
          assert.ok(
            records.documents.some(
              (item) => item.id === row.document_id && item.user_id === user.id,
            ),
          );
          const version = { ...row, id: randomUUID(), created_at: new Date().toISOString() };
          notes.unshift(version);
          return json(project(version), 201);
        }
        assert.equal(params.get("user_id"), "eq." + user.id);
        assert.ok(params.has("document_id"));
        return json(
          notes
            .filter(
              (row) =>
                row.user_id === user.id &&
                "eq." + row.document_id === params.get("document_id") &&
                (!params.has("id") || "eq." + row.id === params.get("id")),
            )
            .map(project),
        );
      }
      case "/auth/v1/signup": {
        const body = await req.json();
        assert.equal(body.data.full_name, "Test Reader");
        assert.equal(url.searchParams.get("redirect_to"), "http://localhost:3000/auth/callback");
        assert.ok(body.code_challenge);
        if (body.email === "restricted@example.invalid")
          return json({ error_code: "email_address_not_authorized", message: "private detail" }, 403);
        if (body.email === "limited@example.invalid")
          return json({ error_code: "over_email_send_rate_limit", message: "private detail" }, 429);
        return json(user);
      }
      case "/auth/v1/token": {
        const body = await req.json();
        if (body.email === "offline@example.invalid")
          return json({ message: "private detail" }, 503);
        if (url.searchParams.get("grant_type") === "pkce") {
          if (!body.code_verifier || body.auth_code !== "valid")
            return json({ message: "Invalid" }, 400);
        } else if (body.email !== user.email && !body.refresh_token) {
          return json({ message: "Invalid credentials" }, 400);
        }
        const current = session();
        issued.add("Bearer " + current.access_token);
        return json(current);
      }
      case "/auth/v1/recover": {
        const body = await req.json();
        assert.ok(body.code_challenge);
        assert.equal(url.searchParams.get("redirect_to"), "http://localhost:3000/auth/callback");
        return json({});
      }
      case "/auth/v1/user":
        if (req.method === "PUT") {
          assert.ok(issued.has(req.headers.get("authorization")));
          assert.ok((await req.json()).password.length >= 8);
          calls.push("password-update");
        }
        return issued.has(req.headers.get("authorization"))
          ? json(user)
          : json({ message: "Invalid session" }, 401);
      case "/rest/v1/profiles":
        assert.equal(url.searchParams.get("id"), "eq." + user.id);
        return json([{ full_name: "Test Reader", avatar_url: records.avatar }]);
      case "/auth/v1/logout":
        return new Response(null, { status: 204 });
      default:
        throw new Error("Unhandled fixture path " + url.pathname);
    }
  };
  const { default: next } = await import("next");
  const app = next({ dev: false, hostname: "localhost", port: 3000, dir: process.cwd() });
  await app.prepare();

  async function request(url, { cookie = "", form, body, method, extra = {} } = {}) {
    const chunks = [];
    const socket = new Duplex({
      highWaterMark: 4194304,
      read() {},
      write(chunk, encoding, done) {
        done();
      },
    });
    const req = new IncomingMessage(socket);
    const headers = { host: "localhost:3000", cookie };
    if (form) {
      const payload = new Response(form);
      const bytes = Buffer.from(await payload.arrayBuffer());
      headers["content-type"] = payload.headers.get("content-type");
      headers["content-length"] = String(bytes.length);
      headers.origin = "http://localhost:3000";
      req.push(bytes);
    }
    if (body) {
      headers["content-length"] = String(body.length);
      req.push(body);
    }
    Object.assign(headers, extra);
    Object.assign(req, {
      url,
      headers,
      rawHeaders: Object.entries(headers).flat(),
      method: method ?? (form ? "POST" : "GET"),
      httpVersion: "1.1",
      httpVersionMajor: 1,
      httpVersionMinor: 1,
      complete: true,
    });
    req.push(null);
    const res = new ServerResponse(req);
    res.assignSocket(socket);
    for (const name of ["write", "end"]) {
      const original = res[name];
      res[name] = function (chunk, ...args) {
        if (chunk) chunks.push(Buffer.from(chunk));
        return original.call(this, chunk, ...args);
      };
    }
    const done = once(res, "finish");
    await app.getRequestHandler()(req, res);
    await done;
    socket.destroy();
    const setCookies = [res.getHeader("set-cookie")].flat().filter(Boolean);
    return {
      html: Buffer.concat(chunks).toString(),
      status: res.statusCode,
      headers: res.getHeaders(),
      location: res.getHeader("location"),
      cookie: setCookies.map((item) => item.split(";")[0]).join("; "),
    };
  }

  return {
    request,
    calls,
    records,
    documents,
    user,
    async close() {
      await app.close();
      globalThis.fetch = original;
    },
  };
}

export function formFor(html, values) {
  const data = new FormData();
  for (const [, name, value] of html.matchAll(
    /<input type="hidden" name="([^"]+)"(?: value="([^"]*)")?/g,
  )) {
    data.set(name, (value || "").replaceAll("&quot;", '"').replaceAll("&amp;", "&"));
  }
  assert.ok([...data.keys()].some((name) => name.startsWith("$ACTION_")));
  for (const [name, value] of Object.entries(values)) data.set(name, value);
  return data;
}
