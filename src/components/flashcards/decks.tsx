"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import type { Deck } from "@/lib/flashcards/schema";
import { submit, useCardAction } from "./actions";
import { LocalTime } from "./time";

function DeckItem({ deck }: { deck: Deck }) {
  const router = useRouter();
  const [editing, edit] = useState(false);
  const { run, busy, error, transition } = useCardAction();
  function change(action: "delete" | "rename", title?: string) {
    if (
      action === "delete" &&
      !window.confirm(
        `Delete “${deck.title}” and all its review history? This cannot be undone. Your PDF will stay in My Library.`,
      )
    )
      return;
    void run(async () => {
      await submit({ action, deck: deck.id, title });
      edit(false);
      transition(() => router.refresh());
    });
  }
  return (
    <Card className="min-w-0 gap-4 p-5" aria-busy={busy}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-muted-foreground">
          Created <LocalTime value={deck.created_at} dateOnly />
        </span>
        <div className="flex">
          <Button
            variant="ghost"
            size="icon"
            aria-label={"Rename " + deck.title}
            disabled={busy}
            onClick={() => edit(!editing)}
          >
            <Pencil />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label={"Delete " + deck.title}
            disabled={busy}
            onClick={() => change("delete")}
          >
            <Trash2 />
          </Button>
        </div>
      </div>
      <div className="grow space-y-1 [overflow-wrap:anywhere]">
        {editing ? (
          <form
            className="flex flex-wrap gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              change("rename", String(new FormData(e.currentTarget).get("title")));
            }}
          >
            <Input
              aria-label="Deck title"
              name="title"
              defaultValue={deck.title}
              required
              maxLength={100}
            />
            <Button disabled={busy}>Save</Button>
            <Button type="button" variant="ghost" disabled={busy} onClick={() => edit(false)}>
              Cancel
            </Button>
          </form>
        ) : (
          <h3 className="text-lg">{deck.title}</h3>
        )}
        <Link
          className="text-sm text-muted-foreground hover:underline"
          prefetch={false}
          href={`/library/${deck.document_id}`}
        >
          {deck.document}
        </Link>
      </div>
      <div className="space-y-2 text-xs text-muted-foreground">
        <div className="flex flex-wrap justify-between gap-2">
          <span>
            {deck.total} cards · {deck.studied} studied
          </span>
          <span>{deck.mastered} mastered</span>
        </div>
        <div className="h-1.5 rounded-full bg-accent">
          <div
            className="h-full rounded-full bg-primary"
            style={{ width: (100 * deck.mastered) / deck.total + "%" }}
          />
        </div>
        <p className="text-accent-foreground">
          {deck.due ? (
            `${deck.due} due now`
          ) : (
            <>
              0 due · Next <LocalTime value={deck.next_review} />
            </>
          )}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        {deck.due > 0 && (
          <Button asChild>
            <Link prefetch={false} href={`/flashcards/${deck.id}`}>
              {deck.studied ? "Resume" : "Study deck"}
            </Link>
          </Button>
        )}
        <Button variant="outline" asChild>
          <Link prefetch={false} href={`/flashcards/${deck.id}?browse=1`}>
            Browse all
          </Link>
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </Card>
  );
}

export function DeckLibrary({ decks }: { decks: Deck[] }) {
  const [query, search] = useState("");
  const [sort, order] = useState("newest");
  const matches = decks.filter((d) =>
    (d.title + " " + d.document).toLowerCase().includes(query.trim().toLowerCase()),
  );
  if (sort === "alpha") matches.sort((a, b) => a.title.localeCompare(b.title));
  if (sort === "due") matches.sort((a, b) => b.due - a.due);
  return (
    <section className="space-y-4">
      <h2 className="text-xl">My decks</h2>
      {decks.length ? (
        <div className="flex flex-wrap gap-3">
          <Input
            className="min-w-40 flex-1"
            aria-label="Search decks or PDFs"
            type="search"
            value={query}
            onChange={(e) => search(e.target.value)}
            placeholder="Search decks or PDFs"
          />
          <select
            className="h-10 rounded-lg border bg-background px-3 text-sm"
            aria-label="Sort decks"
            value={sort}
            onChange={(e) => order(e.target.value)}
          >
            <option value="newest">Newest first</option>
            <option value="due">Most due</option>
            <option value="alpha">Title A–Z</option>
          </select>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">
          Save your first deck to start a review schedule.
        </p>
      )}
      {decks.length > 0 && !matches.length && (
        <p role="status">No matches. Try a different title.</p>
      )}
      <div className="grid gap-4 md:grid-cols-2">
        {matches.map((deck) => (
          <DeckItem key={deck.id} deck={deck} />
        ))}
      </div>
    </section>
  );
}
