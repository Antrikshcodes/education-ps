import { z } from "zod";
import { claudeConfigured, GenerationError } from "@/lib/ai/claude";
import { authorize, privateHeaders, problem } from "@/lib/documents/server";
import { sourcePages } from "@/lib/documents/pages";
import { generate, partition, verified } from "@/lib/notes/generate";
import { styleSchema, notesSchema } from "@/lib/notes/schema";

export const maxDuration = 180;
type Context = RouteContext<"/api/documents/[id]/notes">;
const fields = "id,title,style,created_at";
const json = (data: unknown) => Response.json(data, { headers: privateHeaders });
const command = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("generate"), style: styleSchema }),
  z.strictObject({ action: z.literal("save"), style: styleSchema, notes: notesSchema }),
]);

async function documentAccess(request: Request, context: Context) {
  const access = await authorize(request);
  if (access instanceof Response) return access;
  const { id } = await context.params;
  if (!z.uuid().safeParse(id).success) return problem("Invalid document ID.", 400);
  const needsText = request.method !== "GET" || new URL(request.url).searchParams.has("note");
  const documents = access.client.from("documents");
  const query = needsText
    ? documents.select("id,title,status,extracted_text")
    : documents.select("id,title,status");
  const { data, error } = await query.eq("user_id", access.owner).eq("id", id).maybeSingle();
  if (error) return problem("Couldn’t load this PDF. Try again.", 502);
  if (!data) return problem("Document not found.", 404);
  const text =
    "extracted_text" in data && typeof data.extracted_text === "string" ? data.extracted_text : "";
  if (data.status !== "ready" || (needsText && !text?.trim()))
    return problem("This PDF needs readable, processed text before you can use notes.", 409);
  return { ...access, id, title: String(data.title).slice(0, 240), pages: sourcePages(text) };
}

export async function GET(request: Request, context: Context) {
  const entry = await documentAccess(request, context);
  if (entry instanceof Response) return entry;
  const { client, owner, id, pages } = entry;
  const query = new URL(request.url).searchParams;
  const note = query.get("note");
  if (note !== null) {
    if (!z.uuid().safeParse(note).success) return problem("Invalid notes ID.", 400);
    const { data, error } = await client
      .from("study_notes")
      .select("style,content")
      .eq("user_id", owner)
      .eq("document_id", id)
      .eq("id", note)
      .maybeSingle();
    if (error) return problem("Couldn’t open this version.", 502);
    if (!data) return problem("Notes not found.", 404);
    const style = styleSchema.safeParse(data.style);
    const parsed = notesSchema.safeParse(parseJSON(data.content));
    if (!style.success || !parsed.success || !verified(parsed.data, style.data, pages))
      return problem("This version could not be verified against the PDF.", 422);
    return json({ style: style.data, notes: parsed.data });
  }
  const offset = z.coerce
    .number()
    .int()
    .min(0)
    .max(1000000)
    .safeParse(query.get("offset") ?? 0);
  if (!offset.success) return problem("Invalid offset.", 400);
  const { data, error } = await client
    .from("study_notes")
    .select(fields)
    .eq("user_id", owner)
    .eq("document_id", id)
    .not("style", "is", null)
    .order("created_at", { ascending: false })
    .order("id")
    .range(offset.data, offset.data + 10);
  if (error) return problem("Couldn’t load saved notes. Check the study notes migration.", 502);
  return json({ versions: data.slice(0, 10), more: data.length > 10 });
}

function parseJSON(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

async function readCommand(request: Request) {
  const limit = 128 * 1024;
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json" || !request.body)
    return problem("Send a JSON request.", 415);
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > limit) {
      await reader.cancel();
      return problem("Notes are too large to save.", 413);
    }
    chunks.push(value);
  }
  const parsed = command.safeParse(parseJSON(Buffer.concat(chunks).toString()));
  return parsed.success ? parsed.data : problem("Check the selected style and notes content.", 400);
}

export async function POST(request: Request, context: Context) {
  try {
    const entry = await documentAccess(request, context);
    if (entry instanceof Response) return entry;
    const body = await readCommand(request);
    if (body instanceof Response) return body;
    const { client, owner, id, title, pages } = entry;
    const { style } = body;
    if (body.action === "save") {
      if (!verified(body.notes, style, pages))
        return problem("Check the source references before saving.", 422);
      const { data, error } = await client
        .from("study_notes")
        .insert({
          user_id: owner,
          document_id: id,
          title: body.notes.title,
          content: JSON.stringify(body.notes),
          style,
        })
        .select(fields)
        .single();
      if (error) return problem("Couldn’t save your notes. Keep this tab open and retry.", 502);
      return json({ version: data });
    }
    if (!claudeConfigured())
      return problem(
        "Set ANTHROPIC_API_KEY and ANTHROPIC_MODEL on the server and restart Learnova.",
        503,
      );
    const parts = partition(pages);
    const { data: allowed, error } = await client.rpc("claim_notes_generation");
    if (error) return problem("Couldn’t check usage. Check the study notes migration.", 503);
    if (allowed !== true)
      return problem("You can generate five sets per 10 minutes. Try again later.", 429);
    const notes = await generate(title, style, parts, request.signal);
    return json({ style, notes });
  } catch (error) {
    if (error instanceof GenerationError) return problem(error.message, error.status);
    return problem("Couldn’t process your notes. Please try again.", 502);
  }
}
