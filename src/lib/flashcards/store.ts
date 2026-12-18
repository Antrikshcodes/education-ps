import "server-only";
import { createHmac, hkdfSync, timingSafeEqual } from "node:crypto";
import { serverEnv } from "@/lib/env.server";
import { documentWriter, problem } from "@/lib/documents/server";
import type { serverClient } from "@/lib/supabase/server";
import type { Overview, Preview, StudyCard } from "./schema";

type Client = NonNullable<Awaited<ReturnType<typeof serverClient>>>;

export async function overview(client: Client): Promise<Overview | null> {
  const { data, error } = await client.rpc("flashcard_overview");
  return error ? null : data;
}
export async function queue(
  client: Client,
  deck: string | null,
  browse: boolean,
): Promise<StudyCard[] | null> {
  const { data, error } = await client.rpc("flashcard_queue", { p_deck: deck, p_browse: browse });
  return error ? null : data;
}

// The editable title is intentionally outside the signed content. Use a
// dedicated derived key so the underlying server credential never leaves Node.
export function proof(owner: string, preview: Preview) {
  const secret = serverEnv.supabaseServiceRoleKey?.trim();
  if (!secret) throw new Error("Missing server configuration");
  const key = hkdfSync("sha256", secret, "learnova", "flashcard-preview-v1", 32);
  return createHmac("sha256", Buffer.from(key))
    .update(JSON.stringify([owner, preview]))
    .digest();
}

export async function savePreview(
  owner: string,
  preview: Preview,
  signature: string,
  title: string,
) {
  const writer = documentWriter();
  if (!writer) return problem("Deck storage is not configured.", 503);
  if (!timingSafeEqual(proof(owner, preview), Buffer.from(signature, "hex")))
    return problem("This preview cannot be verified. Generate a new set.", 400);
  const { data, error } = await writer.rpc("save_flashcard_deck", {
    p_owner: owner,
    p_document: preview.document,
    p_id: preview.id,
    p_title: title,
    p_settings: preview.settings,
    p_cards: preview.cards,
  });
  if (error?.code === "23505")
    return problem("This deck was already saved. Check your library.", 409);
  if (error)
    return problem("Couldn’t save the deck. Confirm the source PDF is still available.", 502);
  return { id: data };
}
