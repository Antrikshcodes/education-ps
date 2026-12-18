import "server-only";
import { z } from "zod";
import { authorize, problem } from "@/lib/documents/server";
import { sourcePages } from "@/lib/documents/pages";
import type { Message, Source } from "./types";

type Access = Exclude<Awaited<ReturnType<typeof authorize>>, Response>;
const docFields = "id,title,page_count";
const unavailable = () => problem("Couldn’t load your tutor workspace. Please try again.", 502);

export async function library({ client, owner }: Access, offset: number) {
  const { data, error } = await client
    .from("documents")
    .select(docFields)
    .eq("user_id", owner)
    .eq("status", "ready")
    .order("created_at", { ascending: false })
    .order("id")
    .range(offset, offset + 30);
  if (error) return unavailable();
  return { documents: data.slice(0, 30), more: data.length > 30 };
}

export async function sessions({ client, owner }: Access, document: string, offset: number) {
  const pdf = await client
    .from("documents")
    .select(docFields)
    .eq("user_id", owner)
    .eq("id", document)
    .eq("status", "ready")
    .maybeSingle();
  if (pdf.error) return unavailable();
  if (!pdf.data) return problem("This PDF is unavailable or still processing.", 404);
  const { data, error } = await client
    .from("chat_sessions")
    .select("id,title,updated_at")
    .eq("user_id", owner)
    .eq("document_id", document)
    .order("updated_at", { ascending: false })
    .order("id")
    .range(offset, offset + 20);
  if (error) return unavailable();
  return { pdf: pdf.data, sessions: data.slice(0, 20), more: data.length > 20 };
}

const references = z
  .array(z.strictObject({ page: z.int().positive().nullable(), quote: z.string().min(6).max(240) }))
  .max(8);

export async function conversation(
  { client, owner }: Access,
  document: string,
  session: string | null,
  offset: number,
  limit: number,
) {
  const pdf = await client
    .from("documents")
    .select("title,status,extracted_text,page_count")
    .eq("user_id", owner)
    .eq("id", document)
    .maybeSingle();
  if (pdf.error) return unavailable();
  if (!pdf.data) return problem("PDF not found.", 404);
  const { status, extracted_text: text, page_count: count, title } = pdf.data;
  if (status !== "ready" || typeof text !== "string" || !text.trim())
    return problem("Choose a processed PDF with readable text.", 409);
  const pages = sourcePages(text);
  const pageCount = Number.isInteger(count) && text.split("\f").length === count ? count : null;
  const source = { pages, pageCount, title: String(title).slice(0, 240) };
  if (!session) return { ...source, messages: [] as Message[], more: false };
  const chat = await client
    .from("chat_sessions")
    .select("id")
    .eq("user_id", owner)
    .eq("document_id", document)
    .eq("id", session)
    .maybeSingle();
  if (chat.error) return unavailable();
  if (!chat.data) return problem("Conversation not found for this PDF.", 404);
  const { data, error } = await client
    .from("chat_messages")
    .select("id,role,content,sources,created_at")
    .eq("user_id", owner)
    .eq("session_id", session)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .range(offset, offset + limit);
  if (error) return unavailable();

  // Legacy and user-editable chat rows are untrusted. Recheck references
  // before displaying links, even if the data did not come from this app.
  const byPage = new Map(pages.map((p) => [p.page, p.text.replace(/\s+/gu, " ")]));
  const supported = (s: Source) =>
    s.page === null
      ? pages.some((p) => byPage.get(p.page)?.includes(s.quote))
      : Boolean(pageCount && byPage.get(s.page)?.includes(s.quote));
  const messages: Message[] = data
    .slice(0, limit)
    .reverse()
    .map((row) => ({
      id: row.id,
      role: row.role,
      content: String(row.content).slice(0, 12000),
      created_at: row.created_at,
      sources: references.safeParse(row.sources).data?.filter(supported) ?? [],
    }));
  return { ...source, messages, more: data.length > limit };
}
