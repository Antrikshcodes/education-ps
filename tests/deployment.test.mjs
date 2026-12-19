import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { dirname, resolve } from "node:path";

test("the built document endpoint traces its worker, PDF.js data and native canvas", () => {
  const trace = ".next/server/app/api/documents/route.js.nft.json";
  const { files } = JSON.parse(readFileSync(trace, "utf8"));
  for (const component of [
    "workers/pdf.mts",
    "pdfjs-dist/legacy/build/pdf.mjs",
    "pdfjs-dist/legacy/build/pdf.worker.mjs",
    "pdfjs-dist/cmaps/",
    "pdfjs-dist/standard_fonts/",
    "@napi-rs/canvas-",
  ]) {
    assert.ok(
      files.some(
        (file) =>
          file.replaceAll("\\", "/").includes(component) &&
          (!component.startsWith("@") || file.endsWith(".node")) &&
          existsSync(resolve(dirname(trace), file)),
      ),
      component,
    );
  }
});
