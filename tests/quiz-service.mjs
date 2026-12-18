import assert from "node:assert/strict";

export function quizService(records, user, issued) {
  const rows = (records.quizzes = []);
  return async (req, url) => {
    const p = url.searchParams;
    const fields = p.get("select").split(",");
    const project = (row) => Object.fromEntries(fields.map((k) => [k, row[k]]));
    const admin = req.headers.get("apikey") === process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!admin) {
      assert.ok(issued.has(req.headers.get("authorization")));
      assert.equal(req.method, "GET");
      assert.ok(!fields.some((key) => ["assessment", "answers", "*"].includes(key)));
    }
    if (req.method === "POST") {
      const data = await req.json();
      assert.equal(data.user_id, user.id);
      assert.ok(records.documents.some((d) => d.id === data.document_id && d.user_id === user.id));
      const row = {
        ...data,
        id: crypto.randomUUID(),
        created_at: new Date().toISOString(),
        revision: 0,
        submitted_at: null,
        score: null,
        percentage: null,
      };
      rows.unshift(row);
      return Response.json(project(row), { status: 201 });
    }
    assert.equal(p.get("user_id"), "eq." + user.id);
    if (admin) assert.ok(p.has("id"));
    let selected = rows.filter(
      (row) => row.user_id === user.id && (!p.has("id") || "eq." + row.id === p.get("id")),
    );
    if (req.method === "PATCH") {
      assert.equal(p.get("submitted_at"), "is.null");
      selected = selected.filter(
        (row) => !row.submitted_at && p.get("revision") === "eq." + row.revision,
      );
      const data = await req.json();
      for (const row of selected)
        Object.assign(row, data, {
          percentage:
            data.score === null ? null : Math.round((data.score * 100) / row.total_questions),
        });
    }
    if (p.get("submitted_at") === "not.is.null")
      selected = selected.filter((row) => row.submitted_at);
    const offset = Number(p.get("offset"));
    return Response.json(
      selected.slice(offset, offset + Number(p.get("limit") ?? 100)).map(project),
      { headers: { "content-range": "0-0/" + selected.length } },
    );
  };
}
