import assert from "node:assert/strict";
import { startApp, formFor } from "./app.mjs";
import { test, after } from "node:test";

const workspace = [
  "/dashboard",
  "/library",
  "/ai-tutor",
  "/quizzes",
  "/planner",
  "/flashcards",
  "/analytics",
  "/achievements",
  "/settings",
];
const readings = [
  "attention",
  "eigenvalues",
  "linear-transformations",
  "memory-and-cognition",
  "sorting-algorithms",
].map((slug) => "/library/" + slug);
const sample = "/dashboard?preview=1";
const pages = ["/", ...workspace, ...readings, sample];
const app = await startApp();
after(() => app.close());
const { request, user } = app;
const login = await request("/login");
const credentials = { email: user.email, password: crypto.randomUUID() };
const signedIn = await request("/login", { form: formFor(login.html, credentials) });
assert.equal(signedIn.status, 303);
assert.equal(signedIn.location, "/dashboard");
assert.ok(signedIn.cookie);
const session = { cookie: signedIn.cookie };
const rendered = new Map();
for (const path of pages) {
  const response = await request(path, session);
  assert.equal(response.status, 200, path);
  rendered.set(path, response.html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, ""));
}
function markup(page) {
  return rendered.get(page);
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
        assert.ok(pages.includes(target) || target === "/login", "Unknown route " + target);
      }
    }

    if (page === "/") {
      assert.ok(targets.includes("/dashboard"));
      for (const id of ["#features", "#how-it-works", "#faq"]) assert.ok(targets.includes(id));
    } else {
      for (const dest of ["/", ...workspace]) assert.ok(targets.includes(dest), "Missing " + dest);
      const active = anchors.filter((tag) => tag.includes('aria-current="page"'));
      assert.equal(active.length, 1);
      const current = readings.includes(page) ? "/library" : page.split("?")[0];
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
  const html = markup(sample);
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
  assert.equal(plan, tasks(sample));
  assert.equal(plan.match(/type="checkbox"/g)?.length, 4);
  assert.equal(plan.match(/checked=""/g)?.length, 1);
});

test("all workspace routes require a session, including direct reading links", async () => {
  for (const page of [...workspace, ...readings]) {
    const result = await request(page);
    assert.equal(result.status, 303, page);
    assert.equal(result.location, "/login?next=" + encodeURIComponent(page));
    assert.match(result.headers["cache-control"], /no-store/);
    assert.doesNotMatch(result.html, /Test Reader|Sample study data/);
  }
});

test("workspace renders the signed-in profile and no fictional identity", async () => {
  assert.match(markup("/dashboard"), /Test Reader/);
  assert.match(markup("/settings"), /reader@example.invalid/);
  assert.doesNotMatch(markup("/dashboard"), /Aarav|Demo student/);
  assert.match(markup("/settings"), /Sign out/);
  const response = await request("/login?next=%2Fplanner", session);
  assert.equal(response.location, "/planner");
});

test("credentials, protected destinations and malicious return URLs", async () => {
  const bad = await request("/login", {
    form: formFor(login.html, { ...credentials, email: "unknown@example.invalid" }),
  });
  assert.match(bad.html, /Sign-in failed/);
  assert.equal(bad.cookie, "");
  for (const next of [
    "https://outside.invalid",
    "//outside.invalid",
    "/\\outside.invalid",
    "/library/attention",
  ]) {
    const response = await request("/login", {
      form: formFor(login.html, { ...credentials, next }),
    });
    assert.equal(response.location, next === "/library/attention" ? next : "/dashboard");
  }
});

test("signup validates input, writes PKCE verifier and exchanges confirmation code", async () => {
  const page = await request("/signup");
  const fields = { ...credentials, name: "Test Reader" };
  const invalid = await request("/signup", {
    form: formFor(page.html, { ...fields, password: "short" }),
  });
  assert.match(invalid.html, /Use at least 8 characters/);
  const signup = await request("/signup", { form: formFor(page.html, fields) });
  assert.match(signup.html, /Check your inbox/);
  assert.match(signup.cookie, /code-verifier=/);
  const callback = await request("/auth/callback?code=valid&next=//outside.invalid", {
    cookie: signup.cookie,
  });
  assert.equal(callback.location, "http://localhost:3000/dashboard");
  assert.match(callback.headers["cache-control"], /no-store/);
  assert.ok(callback.cookie.includes("auth-token="));
  const expired = await request("/auth/callback?code=expired", { cookie: signup.cookie });
  assert.equal(expired.location, "http://localhost:3000/login?error=confirmation");
  const missing = await request("/auth/callback");
  assert.equal(missing.location, expired.location);
});

test("sign out clears session cookies and returns to login", async () => {
  const response = await request("/settings", {
    ...session,
    form: formFor(markup("/settings"), {}),
  });
  assert.equal(response.location, "/login");
  assert.ok(app.calls.includes("/auth/v1/logout"));
  assert.match(response.cookie, /auth-token=(;|$)/);
  assert.equal((await request("/dashboard", { cookie: response.cookie })).status, 303);
});

test("missing or private keys disable account access without exposing values", async () => {
  const original = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  try {
    for (const key of ["", "sb_secret_" + crypto.randomUUID()]) {
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = key;
      const page = await request("/login");
      assert.match(page.html, /awaiting setup/);
      if (key) assert.ok(!page.html.includes(key));
      assert.equal((await request("/dashboard", session)).status, 303);
    }
  } finally {
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = original;
  }
});

test("expired sessions rotate the cookie and disable caching before rendering", async () => {
  const [name, encoded] = session.cookie.split("=");
  assert.ok(encoded.startsWith("base64-"));
  const saved = JSON.parse(Buffer.from(encoded.slice(7), "base64url").toString());
  saved.expires_at = 1;
  const expired = name + "=base64-" + Buffer.from(JSON.stringify(saved)).toString("base64url");
  const count = app.calls.filter((path) => path === "/auth/v1/token").length;
  const result = await request("/dashboard", { cookie: expired });
  assert.equal(result.status, 200);
  assert.match(result.headers["cache-control"], /no-store/);
  assert.ok(result.cookie.includes("auth-token=") && result.cookie !== expired);
  assert.equal(app.calls.filter((path) => path === "/auth/v1/token").length, count + 1);
  assert.match(result.html, /Test Reader/);
});

test("a cookie claiming a user without a verified access token cannot open the workspace", async () => {
  const [name, encoded] = session.cookie.split("=");
  const saved = JSON.parse(Buffer.from(encoded.slice(7), "base64url").toString());
  saved.access_token = crypto.randomUUID();
  const tampered = name + "=base64-" + Buffer.from(JSON.stringify(saved)).toString("base64url");
  const result = await request("/dashboard", { cookie: tampered });
  assert.equal(result.status, 303);
  assert.equal(result.location, "/login?next=%2Fdashboard");
  assert.doesNotMatch(result.html, /Test Reader|Sample study data/);
});

test("personal dashboard starts empty and keeps sample activity behind an explicit choice", () => {
  const html = markup("/dashboard");
  assert.match(html, /View sample dashboard/);
  assert.match(html, /No materials yet/);
  assert.match(html, /No data yet/);
  assert.doesNotMatch(html, /7-day streak|86%|Linear Transformations|tasks complete|12h 30m/);
  assert.match(markup(sample), /Sample dashboard/);
  assert.match(markup(sample), /Exit sample/);
});

test("login and signup render branded email and password forms", async () => {
  for (const path of ["/login", "/signup"]) {
    const page = await request(path);
    assert.equal(page.status, 200);
    assert.match(page.html, /type="password"/);
    assert.match(page.html, /type="email"/);
    assert.match(page.html, /study-desk.webp/);
  }
  assert.match(login.html, /Forgot password/);
});

test("password recovery requires a verified session and checks confirmation before updating", async () => {
  const direct = await request("/reset-password");
  assert.equal(direct.location, "/forgot-password");
  const start = await request("/forgot-password");
  const bad = await request("/forgot-password", {
    form: formFor(start.html, { email: "invalid" }),
  });
  assert.match(bad.html, /Enter a valid email/);
  const email = await request("/forgot-password", {
    form: formFor(start.html, { email: user.email }),
  });
  assert.match(email.html, /Check your inbox/);
  assert.ok(email.cookie.includes("code-verifier="));
  const callback = await request("/auth/callback?code=valid", { cookie: email.cookie });
  assert.equal(callback.location, "http://localhost:3000/reset-password");
  const cookie = callback.cookie;
  const reset = await request("/reset-password", { cookie });
  assert.match(reset.html, /Choose a new password/);
  const password = crypto.randomUUID();
  const mismatch = await request("/reset-password", {
    cookie,
    form: formFor(reset.html, { password, confirm: "different" }),
  });
  assert.match(mismatch.html, /passwords don’t match/);
  assert.ok(!app.calls.includes("password-update"));
  const saved = await request("/reset-password", {
    cookie,
    form: formFor(reset.html, { password, confirm: password }),
  });
  assert.ok(app.calls.includes("password-update"));
  assert.equal(saved.location, "/login?password=updated");
  assert.match(saved.cookie, /auth-token=(;|$)/);
  assert.match((await request(saved.location)).html, /Password updated/);
});

test("personal dashboard uses authenticated document metadata and profile avatar", async () => {
  app.records.documents = [
    { id: crypto.randomUUID(), title: "My own reading", status: "ready", progress: 53 },
  ];
  app.records.avatar = "https://images.example.invalid/avatar.webp";
  try {
    const response = await request("/dashboard", session);
    const html = response.html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, "");
    assert.equal(response.status, 200);
    assert.match(html, /My own reading/);
    assert.match(html, /53% complete/);
    assert.match(html, /images.example.invalid\/avatar.webp/);
    assert.doesNotMatch(html, /No materials yet|Linear Transformations/);
  } finally {
    app.records.documents = [];
    app.records.avatar = null;
  }
});

test("document lookup failures do not masquerade as an empty library or expose diagnostics", async () => {
  app.records.unavailable = true;
  try {
    const { html } = await request("/dashboard", session);
    assert.match(html, /Couldn’t load your materials/);
    assert.doesNotMatch(html, /No materials yet|database diagnostic/);
  } finally {
    app.records.unavailable = false;
  }
});
test("auth, workspace and API responses block framing, sniffing and referrer leakage", async () => {
  for (const path of ["/auth/callback?code=expired", "/login", "/dashboard", "/api/rewards"]) {
    const { headers } = await request(path, session);
    assert.equal(headers["x-content-type-options"], "nosniff", path);
    assert.equal(headers["referrer-policy"], "no-referrer", path);
    assert.match(headers["content-security-policy"], /frame-ancestors 'none'/);
    assert.match(headers["content-security-policy"], /object-src 'none'/);
    assert.equal(headers["x-powered-by"], undefined);
  }
});

test("account forms distinguish mail restrictions, throttling and service outages", async () => {
  for (const [page, name, message] of [
    ["/signup", "restricted", /approved addresses/],
    ["/signup", "limited", /email delivery limit/],
    ["/login", "offline", /couldn’t reach the account service/],
  ]) {
    const { html } = await request(page);
    const result = await request(page, {
      form: formFor(html, {
        ...credentials,
        name: "Test Reader",
        email: name + "@example.invalid",
      }),
    });
    assert.match(result.html, message);
    assert.doesNotMatch(result.html, /private detail|Check your inbox<\/h1>/);
    assert.doesNotMatch(result.cookie, /auth-token=/);
  }
});
