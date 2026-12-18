import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { Study } from "@/components/flashcards/study";
import { LocalTime } from "@/components/flashcards/time";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { overview, queue } from "@/lib/flashcards/store";
import { serverClient } from "@/lib/supabase/server";
import { requireViewer } from "@/lib/viewer";

export const metadata = { title: "Review flashcards" };

export default async function ReviewPage({
  params,
  searchParams,
}: PageProps<"/flashcards/[deck]">) {
  await requireViewer();
  const client = await serverClient("read");
  if (!client) return null;
  const { deck } = await params;
  const daily = deck === "due";
  if (!daily && !z.uuid().safeParse(deck).success) notFound();
  const browse = !daily && (await searchParams).browse === "1";
  const [data, cards] = await Promise.all([
    overview(client),
    queue(client, daily ? null : deck, browse),
  ]);
  const item = data?.decks.find((d) => d.id === deck);
  if (data && !daily && !item) notFound();
  const due = item?.due ?? data?.decks.reduce((n, d) => n + d.due, 0) ?? 0;
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link
        prefetch={false}
        href="/flashcards"
        className="inline-flex items-center gap-2 text-sm font-medium text-accent-foreground hover:underline"
      >
        <ArrowLeft className="size-4" /> My decks
      </Link>
      <h1 className="text-3xl [overflow-wrap:anywhere]">
        {daily ? "Due today" : (item?.title ?? "Flashcards")}
      </h1>
      {!data || !cards ? (
        <p role="alert">Couldn’t load your cards. Refresh to try again.</p>
      ) : cards.length ? (
        <Study
          key={deck + String(browse) + cards.map((c) => c.id + c.review_count).join()}
          cards={cards}
          browse={browse}
          today={data.today}
          due={due}
          names={daily ? Object.fromEntries(data.decks.map((d) => [d.id, d.title])) : {}}
        />
      ) : (
        <Card className="items-center p-8 text-center">
          <h2 className="text-xl">You’re all caught up</h2>
          <p className="text-sm text-muted-foreground">
            {data.today} reviews today (UTC) · Nothing due right now.
          </p>
          {item && (
            <p>
              Next review <LocalTime value={item.next_review} />
            </p>
          )}
          {item ? (
            <Button asChild>
              <Link href={`/flashcards/${item.id}?browse=1`}>Browse without rating</Link>
            </Button>
          ) : (
            <Button asChild>
              <Link href="/flashcards">Browse or create a deck</Link>
            </Button>
          )}
        </Card>
      )}
    </div>
  );
}
