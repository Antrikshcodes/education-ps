import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { Overview } from "@/lib/flashcards/schema";

export function Summary({ data }: { data: Overview | null }) {
  if (!data)
    return (
      <Card className="px-5 text-sm" role="alert">
        Couldn’t load flashcards. Check the database setup and refresh.
      </Card>
    );
  const totals = data.decks.reduce(
    (sum, d) => ({
      cards: sum.cards + d.total,
      mastered: sum.mastered + d.mastered,
      due: sum.due + d.due,
    }),
    { cards: 0, mastered: 0, due: 0 },
  );
  return (
    <Card className="flex-row flex-wrap items-center justify-between p-5">
      <div className="space-y-1.5">
        <h2 className="text-xl">
          <span className="text-primary">{totals.due}</span> due today
        </h2>
        <p className="text-sm text-muted-foreground">
          {data.decks.length} {data.decks.length === 1 ? "deck" : "decks"} · {totals.cards} cards ·{" "}
          {totals.mastered} mastered
        </p>
        <p className="text-xs text-muted-foreground">
          {data.today} {data.today === 1 ? "review" : "reviews"} today (UTC)
          {!totals.due && data.decks.length > 0
            ? " · All caught up. Browse a deck for extra practice."
            : ""}
        </p>
      </div>
      {totals.due > 0 && (
        <Button asChild>
          <Link href="/flashcards/due" prefetch={false}>
            Review due cards
          </Link>
        </Button>
      )}
    </Card>
  );
}
