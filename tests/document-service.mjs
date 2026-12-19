import assert from "node:assert/strict";

// Model the Storage and PostgREST wire responses, including narrow select lists.
// PostgreSQL policies are exercised separately in storage.test.mjs.
export function documentService(records, user, issued, key) {
  const files = new Map();
  const history = [];
  const faults = {};
  async function handle(req, url) {
    const prefix = "/storage/v1/object/";
    const json = (data, status = 200, headers = {}) => Response.json(data, { status, headers });
    const write = req.method !== "GET" && !url.pathname.startsWith(prefix + "sign/");
    if (write) assert.ok(req.headers.get("apikey") === key);
    else assert.ok(issued.has(req.headers.get("authorization")));
    if (url.pathname.startsWith(prefix)) {
      const path = url.pathname.slice(prefix.length).replace(/^sign\//, "");
      if (req.method === "DELETE") {
        if (faults.remove) return json({ message: "storage unavailable" }, 400);
        const { prefixes } = await req.json();
        for (const file of prefixes) files.delete(path + "/" + file);
        return json([]);
      }
      if (!write) {
        assert.equal((await req.json()).expiresIn, 60);
        assert.ok(files.has(path));
        return json({ signedURL: "/object/sign/" + path + "?token=test" });
      }
      if (faults.upload) return json({ message: "storage failed" }, 400);
      assert.equal(req.headers.get("content-type"), "application/pdf");
      assert.equal(req.headers.get("x-upsert"), "false");
      files.set(path, Buffer.from(await req.arrayBuffer()));
      return json({ Key: path, Id: crypto.randomUUID() });
    }
    if (req.method === "POST") {
      const row = await req.json();
      assert.equal(row.user_id, user.id);
      row.created_at = row.updated_at = new Date().toISOString();
      records.documents.push(row);
      history.push(row.status);
      return new Response(null, { status: 201 });
    }
    const params = url.searchParams;
    assert.equal(params.get("user_id"), "eq." + user.id);
    const status = params.get("status");
    const matchesStatus = (value) => {
      if (!status) return true;
      if (status.startsWith("in.(")) return status.slice(4, -1).split(",").includes(value);
      return status === "eq." + value;
    };
    const entries = records.documents.filter(
      (item) =>
        (!item.user_id || item.user_id === user.id) &&
        (!params.has("id") || params.get("id") === "eq." + item.id) &&
        (!params.has("storage_path") || params.get("storage_path") === "eq." + item.storage_path) &&
        (!params.has("progress") ||
          params
            .getAll("progress")
            .every((expr) =>
              expr.startsWith("gt.")
                ? item.progress > Number(expr.slice(3))
                : item.progress < Number(expr.slice(3)),
            )) &&
        matchesStatus(item.status),
    );
    if (req.method === "DELETE") {
      if (faults.dbDelete) return json({ message: "database unavailable" }, 400);
      records.documents = records.documents.filter((item) => !entries.includes(item));
      return new Response(null, { status: 204 });
    }
    if (req.method === "PATCH") {
      const values = await req.json();
      if (faults.start && values.status === "processing")
        return json({ message: "start failed" }, 400);
      if (faults.finalize && values.status === "ready")
        return json({ message: "save failed" }, 400);
      for (const item of entries) Object.assign(item, values);
      history.push(values.status);
      if (!params.get("select")) return new Response(null, { status: 204 });
    }
    if (records.unavailable) return json({ message: "database diagnostic" }, 403);
    const projected = entries.map((row) =>
      Object.fromEntries(
        params
          .get("select")
          .split(",")
          .map((field) => [field, row[field]]),
      ),
    );
    return json(
      req.headers.get("accept")?.includes("object+json") ? projected[0] : projected,
      200,
      { "content-range": "0-0/" + entries.length },
    );
  }
  return { handle, files, history, faults };
}
