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

test("dashboard actions lead to readings and the library", () => {
  const html = markup("/dashboard");
  const actions = [...html.matchAll(/<a\b([^>]*)>(.*?)<\/a>/gs)].map(([, attributes, label]) => ({
    target: attributes.match(/href="([^"]+)"/)?.[1],
    label: label.replace(/<[^>]+>/g, "").trim(),
  }));
  const resume = actions.filter(({ label }) => label.startsWith("Continue"));
  assert.equal(resume.length, 3);
  assert.equal(new Set(resume.map((a) => a.target)).size, 2);
  for (const action of resume) assert.ok(readings.includes(action.target));
  assert.equal(actions.find(({ label }) => label === "Upload Material")?.target, "/library");
  assert.equal(html.match(/aria-label="Actions for /g)?.length, 3);
  for (const name of ["Study Time", "Topics Mastered", "Current Streak", "Average Quiz Score"])
    assert.ok(html.includes(name));
});

test("planner and dashboard start with the same four sample tasks", () => {
  const tasks = (page) => markup(page).match(/<ol\b[^>]*>.*?<\/ol>/s)?.[0];
  const plan = tasks("/planner");
  assert.equal(plan, tasks("/dashboard"));
  assert.equal(plan.match(/type="checkbox"/g)?.length, 4);
  assert.equal(plan.match(/checked=""/g)?.length, 1);
});
