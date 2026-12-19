"use client";
import { activitySaved } from "@/lib/rewards/client";
import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { ArrowLeft, ArrowRight, CheckCircle2, RotateCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { Rating, StudyCard } from "@/lib/flashcards/schema";
import { submit, useCardAction } from "./actions";
import { LocalTime } from "./time";

const ratings = [
  ["again", "Again", "I didn’t understand", "text-destructive"],
  ["hard", "Hard", "I struggled", "text-amber-800"],
  ["good", "Good", "I understood", "text-accent-foreground"],
  ["easy", "Easy", "I knew this well", "text-emerald-800"],
] as const;

type Props = {
  cards: StudyCard[];
  browse: boolean;
  today: number;
  due: number;
  names: Record<string, string>;
};

// Only bookmark unscheduled practice. A fresh review always follows the
// server's due order, including any cards that became overdue while away.
const subscribe = () => () => {};
function bookmark(key: string, id?: string) {
  try {
    if (id === "") localStorage.removeItem(key);
    else if (id) localStorage.setItem(key, id);
    else return localStorage.getItem(key);
  } catch {
    // Browsing still works with local storage disabled.
  }
  return null;
}

export function Study({ cards, browse, today, due, names }: Props) {
  const [remaining, setRemaining] = useState(cards);
  const storageKey = "learnova:browse:" + cards[0]?.deck_id;
  const savedCard = useSyncExternalStore(
    subscribe,
    () => (browse ? bookmark(storageKey) : null),
    () => null,
  );
  const [position, setIndex] = useState<number>();
  const index =
    position ??
    Math.max(
      0,
      cards.findIndex((c) => c.id === savedCard),
    );
  const [back, flip] = useState(false);
  const [next, setNext] = useState("");
  const { busy, error, run, clearError } = useCardAction();
  const card = remaining[index];
  const reviewed = cards.length - remaining.length;
  const progress = browse ? index + 1 : reviewed;

  function navigate(delta: number) {
    if (busy || !card) return;
    const target = index + delta;
    if (target < 0 || target >= remaining.length) return;
    clearError();
    flip(false);
    setIndex(target);
    if (browse) bookmark(storageKey, remaining[target].id);
  }
  function rate(rating: Rating) {
    if (!back || browse || busy || !card) return;
    void run(async () => {
      const saved = await submit<{ next: string }>({
        action: "rate",
        deck: card.deck_id,
        card: card.id,
        expected: card.review_count,
        rating,
      });
      activitySaved();
      setNext(saved.next);
      setRemaining(remaining.filter((item) => item.id !== card.id));
      flip(false);
      if (index === remaining.length - 1) setIndex(0);
    });
  }

  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if (!card || busy || e.altKey || e.ctrlKey || e.metaKey || e.repeat || e.defaultPrevented)
        return;
      if (
        e.target instanceof Element &&
        e.target.closest("input,textarea,select,[contenteditable=true],[role=dialog]")
      )
        return;
      if (e.key === "ArrowLeft") navigate(-1);
      else if (e.key === "ArrowRight") navigate(1);
      else if (e.key === " ") {
        if (e.target instanceof Element && e.target.closest("button,a,summary")) return;
        flip(!back);
      } else if (/^[1-4]$/.test(e.key)) rate(ratings[Number(e.key) - 1][0]);
      else return;
      e.preventDefault();
    }
    document.addEventListener("keydown", shortcut);
    return () => document.removeEventListener("keydown", shortcut);
  });

  const status = (
    <p role="status" className="text-center text-sm text-muted-foreground">
      {busy ? (
        "Saving review…"
      ) : next ? (
        <>
          Last card scheduled for <LocalTime value={next} />.
        </>
      ) : browse ? (
        "Browsing won’t change your schedule."
      ) : (
        "Your progress saves after every rating."
      )}
    </p>
  );
  if (!card)
    return (
      <Card className="items-center p-8 text-center">
        <CheckCircle2 className="size-10 text-primary" />
        <h2 className="text-2xl">{due > reviewed ? "Batch complete" : "Session complete"}</h2>
        <p>
          {reviewed} reviewed this session · {today + reviewed} reviews today (UTC)
        </p>
        {status}
        <Button onClick={() => window.location.reload()} variant="outline">
          {due > reviewed ? "Continue with remaining cards" : "Check for new reviews"}
        </Button>
        <Button asChild>
          <Link href="/flashcards" prefetch={false}>
            Back to decks
          </Link>
        </Button>
      </Card>
    );
  return (
    <section className="space-y-5">
      <div className="space-y-2 text-sm">
        <div className="flex flex-wrap justify-between gap-2">
          <span className="font-medium" aria-live="polite">
            Card {reviewed + index + 1} of {cards.length}
          </span>
          <span className="text-muted-foreground">
            {browse
              ? "Browse mode"
              : `${today + reviewed} reviews today (UTC) · ${Math.max(0, due - reviewed)} remaining`}
          </span>
        </div>
        <div
          className="h-1.5 rounded-full bg-accent"
          role="progressbar"
          aria-label={browse ? "Deck position" : "Cards reviewed"}
          aria-valuenow={progress}
          aria-valuemin={0}
          aria-valuemax={cards.length}
        >
          <div
            className="h-full rounded-full bg-primary motion-safe:transition-all"
            style={{ width: (progress * 100) / cards.length + "%" }}
          />
        </div>
      </div>
      <div className="text-center text-sm text-muted-foreground [overflow-wrap:anywhere]">
        {names[card.deck_id] && (
          <p className="mb-1 font-medium text-foreground">{names[card.deck_id]}</p>
        )}
        {card.topic} · {card.card_type} · {card.difficulty} · {card.stage}
      </div>
      <button
        key={card.id}
        aria-pressed={back}
        disabled={busy}
        onClick={() => flip(!back)}
        className="block w-full rounded-2xl [perspective:1200px]"
      >
        <span
          className={`grid min-h-64 [transform-style:preserve-3d] motion-safe:transition-transform motion-safe:duration-300 sm:min-h-80 ${back ? "[transform:rotateY(180deg)]" : ""}`}
        >
          {[card.front, card.back].map((text, i) => (
            <span
              key={i}
              aria-hidden={Boolean(i) !== back}
              className={`col-start-1 row-start-1 flex flex-col items-center justify-between gap-6 rounded-2xl border p-6 shadow-panel [backface-visibility:hidden] sm:p-9 ${i ? "border-primary/20 bg-accent [transform:rotateY(180deg)]" : "bg-card"}`}
            >
              <span className="text-xs font-semibold tracking-widest text-accent-foreground uppercase">
                {i ? "Answer" : "Prompt"}
              </span>
              <span
                className={`max-w-xl whitespace-pre-wrap [overflow-wrap:anywhere] ${i ? "text-lg leading-8" : "text-2xl font-semibold tracking-tight sm:text-3xl"}`}
              >
                {text}
              </span>
              <span className="inline-flex items-center gap-2 text-sm text-muted-foreground">
                <RotateCw className="size-4" />
                {i ? "Show prompt" : "Reveal answer"}
              </span>
            </span>
          ))}
        </span>
      </button>
      {!browse && (
        <fieldset disabled={busy || !back} className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <legend className="mb-3 w-full text-center text-sm font-medium">
            {back ? "How well did you know it?" : "Reveal the answer to rate your recall"}
          </legend>
          {ratings.map(([value, label, hint, color], i) => (
            <button
              key={value}
              className="rounded-xl border bg-card p-3 text-sm font-semibold shadow-control transition-colors enabled:hover:border-primary enabled:hover:bg-muted disabled:opacity-50"
              onClick={() => rate(value)}
            >
              <span className={color}>
                {i + 1} · {label}
              </span>
              <span className="mt-1 block text-xs font-normal text-muted-foreground">{hint}</span>
            </button>
          ))}
        </fieldset>
      )}
      {error && (
        <p role="alert" className="text-center text-sm text-destructive">
          {error}{" "}
          <button className="underline" onClick={() => window.location.reload()}>
            Refresh
          </button>
        </p>
      )}
      <div className="flex items-center justify-between gap-2">
        <Button variant="outline" disabled={busy || !index} onClick={() => navigate(-1)}>
          <ArrowLeft />
          Previous
        </Button>
        {browse && index === cards.length - 1 ? (
          <Button asChild>
            <Link href="/flashcards" onClick={() => bookmark(storageKey, "")}>
              Finish
            </Link>
          </Button>
        ) : (
          <Button
            variant="outline"
            disabled={busy || index === remaining.length - 1}
            onClick={() => navigate(1)}
          >
            Next
            <ArrowRight />
          </Button>
        )}
      </div>
      {status}
      {back && (
        <div className="rounded-xl bg-muted p-4 text-sm leading-6">
          {card.source_quote && (
            <blockquote className="mb-2 [overflow-wrap:anywhere]">“{card.source_quote}”</blockquote>
          )}
          <Link
            className="font-medium text-accent-foreground hover:underline"
            href={`/library/${card.document_id}${card.source_page ? "?page=" + card.source_page : ""}`}
          >
            Open source PDF {card.source_page && "· Page " + card.source_page}
          </Link>
        </div>
      )}
      <p className="hidden text-center text-xs text-muted-foreground sm:block">
        Space to flip · ← → to move{!browse && " · 1–4 to rate after revealing"}
      </p>
    </section>
  );
}
