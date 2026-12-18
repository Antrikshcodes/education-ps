import { z } from "zod";
import { authorize, documentWriter, privateHeaders, problem } from "@/lib/documents/server";
import { claudeConfigured, GenerationError } from "@/lib/ai/claude";
import { readCommand } from "@/lib/ai/request";
import { generateCards } from "@/lib/flashcards/generate";
import { command } from "@/lib/flashcards/schema";
import { overview, proof, queue, savePreview } from "@/lib/flashcards/store";

export const maxDuration = 180;
const json = (value: unknown) =>
  value instanceof Response ? value : Response.json(value, { headers: privateHeaders });
const failure = () => problem("Couldn’t load flashcards. Check the migrations and try again.", 502);

export async function GET(request: Request) {
  const access = await authorize(request);
  if (access instanceof Response) return access;
  const params = new URL(request.url).searchParams;
  const target = params.get("deck");
  if (target === null) {
    const data = await overview(access.client);
    return data ? json(data) : failure();
  }
  const deck = target === "due" ? null : target;
  if (deck !== null) {
    if (!z.uuid().safeParse(deck).success) return problem("Invalid deck.", 400);
    const { data, error } = await access.client
      .from("flashcard_decks")
      .select("id")
      .eq("id", deck)
      .eq("user_id", access.owner)
      .maybeSingle();
    if (error) return failure();
    if (!data) return problem("Deck not found.", 404);
  }
  const cards = await queue(access.client, deck, deck !== null && params.get("browse") === "1");
  return cards ? json({ cards }) : failure();
}

export async function POST(request: Request) {
  try {
    const access = await authorize(request);
    if (access instanceof Response) return access;
    const body = await readCommand(
      request,
      command,
      256 * 1024,
      "Check the deck, settings or rating and try again.",
    );
    if (body instanceof Response) return body;
    const { client, owner } = access;
    if (body.action === "rate") {
      const { data, error } = await client.rpc("rate_flashcard", {
        p_deck: body.deck,
        p_card: body.card,
        p_expected: body.expected,
        p_rating: body.rating,
      });
      if (error?.code === "42501") return problem("Card not found in this deck.", 404);
      if (error?.code === "PT409")
        return problem("This card is no longer due. Refresh to resume.", 409);
      if (error) return problem("Couldn’t save the rating. Refresh to check progress.", 502);
      return json(data);
    }
    if (body.action === "rename" || body.action === "delete") {
      const table = client.from("flashcard_decks");
      const mutation =
        body.action === "rename" ? table.update({ title: body.title }) : table.delete();
      const { data, error } = await mutation
        .eq("user_id", owner)
        .eq("id", body.deck)
        .select("id")
        .maybeSingle();
      if (error) return problem("Couldn’t update this deck. Try again.", 502);
      return data ? json(data) : problem("Deck not found.", 404);
    }
    const document = body.action === "save" ? body.preview.document : body.document;
    const { data: pdf, error } = await client
      .from("documents")
      .select("status,extracted_text,page_count")
      .eq("user_id", owner)
      .eq("id", document)
      .maybeSingle();
    if (error) return failure();
    if (!pdf) return problem("Document not found.", 404);
    if (pdf.status !== "ready" || !pdf.extracted_text?.trim())
      return problem("Choose a ready PDF with readable text.", 409);
    if (body.action === "save")
      return json(await savePreview(owner, body.preview, body.proof, body.title));
    if (!claudeConfigured())
      return problem(
        "Set ANTHROPIC_API_KEY and ANTHROPIC_MODEL on the server to generate cards.",
        503,
      );
    if (!documentWriter()) return problem("Deck storage is not configured.", 503);
    const quota = await client.rpc("claim_flashcard_generation");
    if (quota.error) return failure();
    if (quota.data !== true)
      return problem("Five generations are available per 10 minutes. Try again later.", 429);
    const preview = await generateCards(
      document,
      pdf.extracted_text,
      pdf.page_count,
      body.settings,
      request.signal,
    );
    return json({ preview, proof: proof(owner, preview).toString("hex") });
  } catch (error) {
    if (error instanceof GenerationError) return problem(error.message, error.status);
    return problem("Couldn’t process this flashcard request. Please try again.", 502);
  }
}
