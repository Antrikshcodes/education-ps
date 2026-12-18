import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";

const workspace = [
  "/dashboard",
  "/library",
  "/ai-tutor",
  "/planner",
  "/flashcards",
  "/analytics",
  "/settings",
];
const buildRoot = ".next/server/app";
const readings = readdirSync(buildRoot + "/library")
  .filter((file) => file.endsWith(".html"))
  .map((file) => "/library/" + file.slice(0, -5));
const pages = ["/", ...workspace, ...readings];

function markup(page) {
  const slug = page.slice(1) || "index";
  return readFileSync(buildRoot + "/" + slug + ".html", "utf8").replace(
    /<script\b[^>]*>[\s\S]*?<\/script>/g,
    "",
  );
}

for (const page of pages) {
  test(page + " renders and all navigation targets exist", () => {
    const html = markup(page);
    assert.equal(html.match(/<h1\b/g)?.length, 1);
    assert.match(html, /<main id="main"/);
    const anchors = html.match(/<a\b[^>]*>/g) ?? [];
    const targets = anchors.map((tag) => tag.match(/href="([^"]+)"/)?.[1]);

    for (const target of targets) {
      assert.ok(target, "Found an empty link");
      if (target.startsWith("#")) {
        assert.ok(html.includes('id="' + target.slice(1) + '"'), "Missing " + target);
      } else {
        assert.ok(pages.includes(target), "Unknown route " + target);
      }
    }

    if (page === "/") {
      assert.ok(targets.includes("/dashboard"));
      for (const id of ["#features", "#how-it-works", "#faq"]) assert.ok(targets.includes(id));
    } else {
      for (const dest of ["/", ...workspace]) assert.ok(targets.includes(dest), "Missing " + dest);
      const active = anchors.filter((tag) => tag.includes('aria-current="page"'));
      assert.equal(active.length, 1);
      const current = readings.includes(page) ? "/library" : page;
      assert.ok(active[0].includes('href="' + current + '"'));
      assert.match(html, /aria-label="Search study materials"/);
      assert.match(html, /aria-label="Open menu"/);
      if (page === "/library") {
        for (const dest of readings) assert.ok(targets.includes(dest));
      }
    }
  });
}
