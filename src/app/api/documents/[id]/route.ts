import { readCommand } from "@/lib/ai/request";
import { z } from "zod";
import {
  authorize,
  bucket,
  documentWriter,
  objectPath,
  privateHeaders,
  problem,
} from "@/lib/documents/server";

type Context = RouteContext<"/api/documents/[id]">;

async function owned(request: Request, context: Context) {
  const access = await authorize(request);
  if (access instanceof Response) return access;
  const { id } = await context.params;
  if (!z.uuid().safeParse(id).success) return problem("Invalid document ID.", 400);
  const { client, owner } = access;
  const { data, error } = await client
    .from("documents")
    .select("storage_path,original_filename,status,updated_at")
    .eq("user_id", owner)
    .eq("id", id)
    .maybeSingle();
  if (error) return problem("Couldn’t check the document. Try again.", 502);
  if (!data) return problem("Document not found.", 404);
  const path = objectPath(owner, id);
  if (data.storage_path !== path) return problem("This older entry has no managed PDF.", 409);
  return { owner, id, path, client, data };
}

export async function GET(request: Request, context: Context) {
  const entry = await owned(request, context);
  if (entry instanceof Response) return entry;
  const { data, error } = await entry.client.storage
    .from(bucket)
    .createSignedUrl(entry.path, 60, { download: entry.data.original_filename });
  if (error) return problem("This PDF is unavailable. Try again later.", 502);
  return new Response(null, {
    status: 303,
    headers: { ...privateHeaders, Location: data.signedUrl },
  });
}

export async function DELETE(request: Request, context: Context) {
  const entry = await owned(request, context);
  if (entry instanceof Response) return entry;
  const { owner, id, path, data } = entry;
  if (
    ["pending", "processing"].includes(data.status) &&
    Date.now() - Date.parse(data.updated_at) < 180000
  ) {
    return problem("This upload is still in progress. Try again in a few minutes.", 409);
  }
  const writer = documentWriter();
  if (!writer) return problem("Deletion is unavailable. Please try again later.", 503);
  // Delete the exact private object first. A failed DB delete leaves a visible
  // entry whose deletion can be retried (Storage remove tolerates absent files).
  const removed = await writer.storage.from(bucket).remove([path]);
  if (removed.error)
    return problem("Storage deletion failed. Your library entry was kept. Please retry.", 502);
  const result = await writer
    .from("documents")
    .delete()
    .eq("user_id", owner)
    .eq("id", id)
    .eq("storage_path", path);
  if (result.error) {
    const marked = await writer
      .from("documents")
      .update({
        status: "failed",
        processing_error: "File removed. Retry deletion to clear this entry.",
        extracted_text: null,
      })
      .eq("user_id", owner)
      .eq("id", id);
    return problem(
      marked.error
        ? "File removed, but the database is unavailable. Retry deletion to remove the record and text."
        : "PDF removed, but record deletion failed. Please retry deletion.",
      502,
    );
  }
  return new Response(null, { status: 204, headers: privateHeaders });
}
const marker = z.strictObject({ page: z.int().min(1).max(500) });
export async function PATCH(request: Request, context: Context) {
  const access = await authorize(request);
  if (access instanceof Response) return access;
  const { id } = await context.params;
  if (!z.uuid().safeParse(id).success) return problem("Invalid document ID.", 400);
  const input = await readCommand(request, marker, 512, "Choose a valid page.");
  if (input instanceof Response) return input;
  const { data, error } = await access.client.rpc("mark_pdf_read", {
    p_document: id,
    p_page: input.page,
  });
  if (error) return problem("Couldn’t save your place. Try again.", 502);
  if (data === null) return problem("Page unavailable. Refresh the document.", 404);
  return Response.json({ progress: data }, { headers: privateHeaders });
}
