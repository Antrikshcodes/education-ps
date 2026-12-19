import test from "node:test";
import assert from "node:assert/strict";
import { askTutor } from "../src/lib/tutor/client.ts";

const input = { document: crypto.randomUUID(), session: null, previous: null, question: "How?" };
test("browser decoder shows verified Unicode paragraphs before persistence completes", async (t) => {
  let pipe;
  const received = [];
  const stream = new ReadableStream({
    start(controller) {
      pipe = controller;
    },
  });
  t.mock.method(globalThis, "fetch", async () => new Response(stream));
  const ready = Promise.withResolvers();
  const result = askTutor(input, new AbortController().signal, (text) => {
    received.push(text);
    ready.resolve();
  });
  const line = (data) => new TextEncoder().encode(JSON.stringify(data) + "\n");
  for (const byte of line({ type: "paragraph", text: "गति · Δx" }))
    pipe.enqueue(Uint8Array.of(byte));
  await ready.promise;
  assert.deepEqual(received, ["गति · Δx"]);
  const session = crypto.randomUUID();
  pipe.enqueue(line({ type: "done", session, answer: { content: "गति · Δx", sources: [] } }));
  pipe.close();
  assert.equal((await result).session, session);
});
test("stopping a tutor fetch cancels the request and incomplete streams cannot signal success", async (t) => {
  const stop = new AbortController();
  const mock = t.mock.method(
    globalThis,
    "fetch",
    async (_, init) =>
      new Response(
        new ReadableStream({
          start(pipe) {
            init.signal.addEventListener("abort", () => pipe.error(init.signal.reason));
          },
        }),
      ),
  );
  const result = askTutor(input, stop.signal, () => {});
  stop.abort();
  await assert.rejects(result, { name: "AbortError" });
  mock.mock.mockImplementation(
    async () => new Response('{"type":"paragraph","text":"Incomplete"}\n'),
  );
  await assert.rejects(
    askTutor(input, new AbortController().signal, () => {}),
    /interrupted/,
  );
});
test("malformed stream chunks never expose parser diagnostics or claim a saved chat", async (t) => {
  const mock = t.mock.method(globalThis, "fetch", async () => new Response("private diagnostic\n"));
  await assert.rejects(
    askTutor(input, new AbortController().signal, () => assert.fail()),
    /interrupted/,
  );
  mock.mock.mockImplementation(async () => new Response('{"type":"done"}\n'));
  await assert.rejects(
    askTutor(input, new AbortController().signal, () => assert.fail()),
    /Unexpected reply/,
  );
});
