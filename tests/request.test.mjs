import assert from "node:assert/strict";
import { test } from "node:test";
import { requestJSON } from "../src/lib/request.ts";

test("JSON requests redact gateway failures, distinguish expired sessions and keep safe quota guidance", async (t) => {
  const responses = [
    new Response("<html>private gateway error</html>", { status: 502 }),
    new Response("unparseable"),
    Response.json({ error: "private auth details" }, { status: 401 }),
    Response.json({ error: "Please retry in a few minutes." }, { status: 429 }),
  ];
  t.mock.method(globalThis, "fetch", async () => responses.shift());
  for (const message of [
    /couldn’t confirm/i,
    /couldn’t confirm/i,
    /session expired/i,
    /retry in a few minutes/,
  ]) {
    await assert.rejects(requestJSON("/api/example"), message);
  }
});

test("paid requests have a deadline and are never replayed after ambiguous failure", async (t) => {
  const call = t.mock.method(
    globalThis,
    "fetch",
    (_, init) =>
      new Promise((resolve, reject) => {
        assert.equal(init.method, "POST");
        assert.equal(init.cache, "no-store");
        const watchdog = setTimeout(() => reject(new Error("missing deadline")), 1000);
        init.signal.addEventListener(
          "abort",
          () => {
            clearTimeout(watchdog);
            reject(init.signal.reason);
          },
          { once: true },
        );
      }),
  );
  await assert.rejects(
    requestJSON("/api/example", { action: "generate" }, { timeout: 10 }),
    /timed out/,
  );
  assert.equal(call.mock.callCount(), 1);
});

test("search cancellation stays distinct from offline failures", async (t) => {
  const controller = new AbortController();
  controller.abort();
  t.mock.method(globalThis, "fetch", async (_, init) => {
    init.signal.throwIfAborted();
    throw new Error("private transport details");
  });
  await assert.rejects(requestJSON("/api/example", {}, { signal: controller.signal }), {
    name: "AbortError",
  });
  await assert.rejects(requestJSON("/api/example"), /Connection interrupted/);
});
