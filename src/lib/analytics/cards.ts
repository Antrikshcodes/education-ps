import type { Deck } from "./schema";

export function cardSummary(decks: Deck[]) {
  // The latest rating per card contributes once to reviewed and topic evidence.
  // Every event remains visible in the daily activity series.
  return decks.reduce(
    (total, d) => ({
      total: total.total + d.total,
      reviewed: total.reviewed + d.reviewed,
      mastered: total.mastered + d.mastered,
      due: total.due + d.due,
      later: total.later + d.later,
      upcoming: total.upcoming + d.upcoming,
    }),
    { total: 0, reviewed: 0, mastered: 0, due: 0, later: 0, upcoming: 0 },
  );
}
