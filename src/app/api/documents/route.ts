import {
  authorize,
  bucket,
  documentWriter,
  objectPath,
  privateHeaders,
  problem,
} from "@/lib/documents/server";
import {
  hasPdfHeader,
  MAX_BYTES,
  PDF_TYPE,
  validatePdf,
  documentFields,
} from "@/lib/documents/pdf";
import { extractPdf, reserveUpload } from "@/lib/documents/extract";

export const runtime = "nodejs";
export const maxDuration = 180;

// A raw file body avoids multipart buffering. Check the actual byte count
// while reading, even when the transport supplied a Content-Length.
async function readUpload(request: Request) {
  let name: string;
  try {
    name = decodeURIComponent(request.headers.get("x-pdf-name") ?? "");
  } catch {
    return problem("Invalid filename.", 400);
  }
  const length = request.headers.get("content-length");
  const expected = length === null ? null : Number(length);
  if (expected !== null && (!Number.isSafeInteger(expected) || expected < 0))
    return problem("Invalid file size.", 400);
  if (expected !== null && expected > MAX_BYTES) return problem("The file exceeds 20 MB.", 413);
  const issue = validatePdf(name, request.headers.get("content-type") ?? "", expected ?? 1);
  if (issue) return problem(issue, 400);
  const reader = request.body?.getReader();
  if (!reader) return problem("This file is empty.", 400);
  const buffer = new Uint8Array(expected ?? MAX_BYTES);
  let offset = 0;
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    void reader.cancel().catch(() => undefined);
  }, 60000);
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (value.length > buffer.length - offset) {
        await reader.cancel();
        return problem("The upload exceeds its declared size or 20 MB.", 413);
      }
      buffer.set(value, offset);
      offset += value.length;
    }
  } catch {
    return problem("Upload interrupted. Please try again.", 400);
  } finally {
    clearTimeout(timer);
  }
  if (timedOut) return problem("Upload timed out. Please retry.", 408);
  if (!offset || (expected !== null && offset !== expected))
    return problem("The upload is empty or incomplete.", 400);
  const bytes = buffer.subarray(0, offset);
  if (!hasPdfHeader(bytes) || !new TextDecoder().decode(bytes.subarray(-2048)).includes("%%EOF")) {
    return problem("Invalid or incomplete PDF. Export a fresh copy and try again.", 400);
  }
  return { name, bytes };
}

export async function POST(request: Request) {
  const access = await authorize(request);
  if (access instanceof Response) return access;
  const writer = documentWriter();
  if (!writer) return problem("Private uploads are awaiting server setup.", 503);
  const release = reserveUpload();
  if (!release) return problem("Other PDFs are processing. Try again shortly.", 429);
  try {
    const input = await readUpload(request);
    if (input instanceof Response) return input;
    const { owner } = access;
    const { name, bytes } = input;
    const id = crypto.randomUUID();
    const path = objectPath(owner, id);
    const storage = writer.storage.from(bucket);
    const scoped = (values: Record<string, unknown>) =>
      writer.from("documents").update(values).eq("user_id", owner).eq("id", id);
    const { error } = await writer.from("documents").insert({
      id,
      user_id: owner,
      title: name.slice(0, -4).trim(),
      original_filename: name,
      file_type: PDF_TYPE,
      file_size: bytes.byteLength,
      storage_path: path,
      status: "pending",
    });
    if (error)
      return problem("Couldn’t create the document. Check the database setup and retry.", 502);

    const uploaded = await storage.upload(path, bytes, {
      contentType: PDF_TYPE,
      cacheControl: "0",
      upsert: false,
    });
    if (uploaded.error) {
      // An interrupted request may have stored the object despite a lost response.
      const cleanup = await storage.remove([path]);
      if (!cleanup.error) {
        const removed = await writer.from("documents").delete().eq("user_id", owner).eq("id", id);
        if (!removed.error) return problem("Storage upload failed. Please try again.", 502);
      }
      const marked = await scoped({
        status: "failed",
        processing_error: "Upload interrupted. Delete this entry and try again.",
      });
      return problem(
        marked.error
          ? "Upload and cleanup failed. Refresh the library before retrying."
          : "Upload failed. Delete the incomplete entry and try again.",
        502,
      );
    }
    const processing = await scoped({ status: "processing" }).select("id").single();
    const result = processing.error
      ? { pages: null, text: null, error: "Couldn’t start extraction. Upload the PDF again." }
      : await extractPdf(bytes);
    const saved = await scoped({
      status: result.error ? "failed" : "ready",
      page_count: result.pages,
      extracted_text: result.text,
      processing_error: result.error,
    })
      .select(documentFields)
      .single();
    if (saved.error) {
      const marked = await scoped({
        status: "failed",
        processing_error: "Couldn’t save extracted text. Upload the PDF again.",
      }).in("status", ["pending", "processing"]);
      return problem(
        marked.error
          ? "PDF stored, but status could not be saved. Refresh the library."
          : "PDF stored, but saving extraction results failed. Refresh the library.",
        502,
      );
    }
    return Response.json({ document: saved.data }, { status: 201, headers: privateHeaders });
  } finally {
    release();
  }
}
