import test from "node:test";
import assert from "node:assert/strict";
import { sourcePages } from "../src/lib/documents/pages.ts";
import { retrieve } from "../src/lib/tutor/retrieve.ts";

test("retrieve a focused passage from a long PDF and carry the topic through a follow-up", () => {
  const pages = Array.from({ length: 480 }, (_, index) => ({
    page: index + 1,
    text: ("Section " + index + " common material. ").repeat(70),
  }));
  pages[306].text = "Chlorophyll absorbs light for photosynthesis.";
  for (const [question, history] of [
    ["Explain chlorophyll", []],
    [
      "Give me an example.",
      [
        { role: "user", content: "How does photosynthesis work?" },
        { role: "assistant", content: "Plants use light." },
      ],
    ],
    ["Explain page 307", []],
  ]) {
    const selected = retrieve(pages, 480, question, history);
    assert.ok(selected.some((item) => item.page === 307 && item.text.includes("Chlorophyll")));
    assert.ok(selected.length <= 8);
    assert.ok(selected.every((item) => item.text.length <= 1750));
  }
});
test("blank pages keep their positions and missing metadata cannot invent references", () => {
  const pages = sourcePages("One\f\fExamples of gravity.");
  assert.deepEqual(
    pages.map((p) => p.page),
    [1, 3],
  );
  assert.equal(retrieve(pages, 3, "Explain gravity", []).at(-1).page, 3);
  assert.ok(retrieve(pages, null, "Explain gravity", []).every((p) => p.page === null));
  assert.deepEqual(retrieve(sourcePages(" \f "), 2, "Question", []), []);
});
test("broad questions sample the start and end of a long reading", () => {
  const pages = sourcePages(Array.from({ length: 50 }, (_, i) => "Section " + i).join("\f"));
  const selection = retrieve(
    pages,
    50,
    "Explain the most important concepts in this document.",
    [],
  );
  assert.equal(selection[0].page, 1);
  assert.equal(selection.at(-1).page, 50);
});
