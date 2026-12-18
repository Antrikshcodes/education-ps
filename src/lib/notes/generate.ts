import "server-only";
import { z } from "zod";
import { createClaude, GenerationError } from "@/lib/ai/claude";
import { digestPrompt, notesPrompt } from "./prompts";
import { citation, notesSchema, type Notes, type Style } from "./schema";

type Page = { page: number; text: string };
// Claude can decline an insufficient source without having to invent required fields.
const synthesis = z.strictObject({ guide: notesSchema.nullable() });
const digest = z.strictObject({
  evidence: z.array(citation.extend({ point: z.string().trim().min(1).max(600) })).max(10),
});
const normalize = (s: string) => s.replace(/\s+/gu, " ").trim();

function supported(source: z.infer<typeof citation>, pages: Page[]) {
  const quote = normalize(source.quote);
  return (
    quote.length >= 6 &&
    pages.some((p) => p.page === source.page && normalize(p.text).includes(quote))
  );
}

export function verified(notes: Notes, style: Style, pages: Page[]) {
  const titles = notes.topics.map((t) => normalize(t.title).toLowerCase());
  return (
    new Set(titles).size === titles.length &&
    notes.topics.every((t) => supported(t.source, pages)) &&
    (style !== "exam" || (notes.shortQuestions.length > 0 && notes.longQuestions.length > 0))
  );
}

export function sourcePages(text: string) {
  return text
    .split("\f")
    .map((text, i) => ({ page: i + 1, text }))
    .filter((p) => p.text.trim());
}

// Keep page numbers even when a very long page spans multiple requests.
export function partition(pages: Page[]) {
  const parts: Page[][] = [];
  const limit = 24000;
  let remaining = 0;
  for (const page of pages) {
    let text = page.text;
    while (text) {
      if (!remaining) {
        if (parts.length === 8)
          throw new GenerationError(
            "This PDF exceeds the notes limit of 192,000 characters. Upload individual chapters.",
            413,
          );
        parts.push([]);
        remaining = limit;
      }
      let end = Math.min(remaining, text.length);
      if (end < text.length && /[\uD800-\uDBFF]/.test(text[end - 1])) end--;
      if (end) parts[parts.length - 1].push({ page: page.page, text: text.slice(0, end) });
      text = text.slice(end);
      remaining = text ? 0 : remaining - end;
    }
  }
  if (!parts.length) throw new GenerationError("This PDF has no readable text.", 422);
  return parts;
}

export async function generate(
  title: string,
  style: Style,
  parts: Page[][],
  requestSignal: AbortSignal,
) {
  const stop = new AbortController();
  const signal = AbortSignal.any([requestSignal, stop.signal, AbortSignal.timeout(165000)]);
  const ask = createClaude(signal);
  try {
    let evidence = parts[0];
    let input: unknown = { title, pages: evidence };
    if (parts.length > 1) {
      const summaries: z.infer<typeof digest>[] = [];
      // Two calls at a time, with ordered synthesis and a shared deadline.
      for (let i = 0; i < parts.length; i += 2) {
        const batch = await Promise.all(
          parts
            .slice(i, i + 2)
            .map((pages, index) =>
              ask(
                digest,
                digestPrompt,
                { title, part: i + index + 1, total: parts.length, pages },
                1800,
                (result) => result.evidence.every((item) => supported(item, pages)),
              ),
            ),
        );
        summaries.push(...batch);
      }
      evidence = summaries.flatMap((s) => s.evidence.map((e) => ({ page: e.page, text: e.quote })));
      if (!evidence.length)
        throw new GenerationError(
          "The PDF has too little readable study material. Try a different source.",
          422,
        );
      input = { title, summaries };
    }
    const { guide } = await ask(
      synthesis,
      notesPrompt(style),
      input,
      style === "concise" ? 3000 : 6500,
      (result) => result.guide === null || verified(result.guide, style, evidence),
    );
    if (!guide)
      throw new GenerationError(
        "The PDF does not provide enough information for these notes. Try another style or a more complete source.",
        422,
      );
    return guide;
  } finally {
    stop.abort();
  }
}
