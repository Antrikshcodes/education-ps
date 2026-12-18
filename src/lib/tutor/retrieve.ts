export type Passage = { id: number; page: number | null; text: string };
type History = { role: string; content: string };

const fillers = new Set(
  "a an and are as at be by can could did do does for from give how i in is it its me of on or please should that the their them there these this to was what when where which who why with would you your explain example examples document pdf concept concepts important topic topics chapter teach simpler simply step beginner exam main most like material about page pages more".split(
    " ",
  ),
);

function tokens(input: string) {
  return (
    input
      .normalize("NFKC")
      .toLowerCase()
      .match(/[\p{L}\p{M}\d_]+/gu) ?? []
  ).filter((token) => !fillers.has(token) && token.length <= 60);
}

// A missing or inconsistent page count means we can still quote the PDF,
// but cannot reliably link to a numbered page.
export function retrieve(
  pages: { page: number; text: string }[],
  pageCount: number | null,
  question: string,
  history: History[],
): Passage[] {
  const weights = new Map<string, number>();
  function addTerms(text: string, weight: number, limit: number) {
    for (const term of [...new Set(tokens(text))].slice(0, limit)) {
      weights.set(term, Math.max(weights.get(term) ?? 0, weight));
    }
  }
  addTerms(question, 5, 48);
  const followUp =
    tokens(question).length < 4 ||
    /\b(it|this|that|those|these|again|they|them|simpler|example)\b/i.test(question);
  if (followUp)
    for (const message of history.slice(-4).reverse()) {
      addTerms(message.content, message.role === "user" ? 1.5 : 0.45, 14);
    }
  const requested = Number(question.match(/\b(?:page|p\.)\s*(\d+)\b/i)?.[1]);
  const frequency = new Map<string, number>();
  const chunks: Array<Omit<Passage, "id"> & { matches: Map<string, number> }> = [];
  for (const page of pages) {
    const text = page.text.replace(/\s+/gu, " ").trim();
    for (let offset = 0; offset < text.length; offset += 1550) {
      const chunk = text.slice(offset, offset + 1750).trim();
      if (!chunk) continue;
      const matches = new Map<string, number>();
      for (const word of tokens(chunk)) {
        if (weights.has(word)) matches.set(word, (matches.get(word) ?? 0) + 1);
      }
      for (const word of matches.keys()) frequency.set(word, (frequency.get(word) ?? 0) + 1);
      chunks.push({
        page: pageCount && page.page <= pageCount ? page.page : null,
        text: chunk,
        matches,
      });
      if (offset + 1750 >= text.length) break;
    }
  }
  const ranked = chunks
    .map((chunk, index) => {
      let score = chunk.page === requested ? 1000 : 0;
      for (const [term, hits] of chunk.matches) {
        const rarity = Math.log(1 + chunks.length / (frequency.get(term) ?? 1));
        score += (weights.get(term) ?? 0) * rarity * (1 + Math.min(hits - 1, 3) * 0.2);
      }
      return { index, score };
    })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score);
  // Sample across the reading for broad overview questions. Keep one
  // neighboring passage when a focused answer straddles a chunk boundary.
  const chosen = new Set(ranked.slice(0, 6).map((item) => item.index));
  if (ranked.length) {
    for (const delta of [1, -1]) {
      const neighbor = ranked[0].index + delta;
      if (chunks[neighbor]) chosen.add(neighbor);
    }
  } else {
    const count = Math.min(chunks.length, 8);
    for (let i = 0; i < count; i++)
      chosen.add(Math.round((i * (chunks.length - 1)) / Math.max(1, count - 1)));
  }
  return [...chosen]
    .sort((a, b) => a - b)
    .map((index, i) => ({
      id: i + 1,
      page: chunks[index].page,
      text: chunks[index].text,
    }));
}
