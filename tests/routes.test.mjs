import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

// These pages are all prerendered in Phase 1. Exercise the actual production markup.
const pages = ["/", "/dashboard", "/library", "/planner", "/settings"];

for (const page of pages) {
  test(page + " renders and all navigation targets exist", () => {
    const slug = page.slice(1) || "index";
    const html = readFileSync(".next/server/app/" + slug + ".html", "utf8").replace(
      /<script\b[^>]*>[\s\S]*?<\/script>/g,
      "",
    );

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
      for (const dest of pages) assert.ok(targets.includes(dest), "Missing " + dest);
      const active = anchors.filter((tag) => tag.includes('aria-current="page"'));
      assert.equal(active.length, 1);
      assert.ok(active[0].includes('href="' + page + '"'));
    }
  });
}
