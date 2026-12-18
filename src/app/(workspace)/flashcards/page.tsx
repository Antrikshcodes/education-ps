import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { PageHeader } from "@/components/layout/page-header";
import { Generator } from "@/components/flashcards/generator";
import { DeckLibrary } from "@/components/flashcards/decks";
import { Summary } from "@/components/flashcards/summary";
import { overview } from "@/lib/flashcards/store";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { requireViewer } from "@/lib/viewer";
import { serverClient } from "@/lib/supabase/server";
import { claudeConfigured } from "@/lib/ai/claude";
import { library } from "@/lib/tutor/store";
export const metadata = { title: "Flashcards" };
function pageNumber(value: unknown) {
  const page = Number(value);
  return Number.isInteger(page) && page >= 1 && page <= 100000 ? page : 1;
}

export default async function FlashcardsPage({ searchParams }: PageProps<"/flashcards">) {
  const viewer = await requireViewer();
  const client = await serverClient("read");
  const query = await searchParams;
  const group = pageNumber(query.pdfPage);
  const selected = query.document;
  if (selected !== undefined && !z.uuid().safeParse(selected).success) notFound();
  if (!client) return null;
  const [pdfs, data] = await Promise.all([
    library({ client, owner: viewer.id }, (group - 1) * 30),
    overview(client),
  ]);
  let documents = pdfs instanceof Response ? [] : pdfs.documents;
  if (typeof selected === "string") {
    const item =
      documents.find((d) => d.id === selected) ??
      (
        await client
          .from("documents")
          .select("id,title,page_count")
          .eq("user_id", viewer.id)
          .eq("id", selected)
          .eq("status", "ready")
          .maybeSingle()
      ).data;
    if (!item) notFound();
    documents = [item, ...documents.filter((d) => d.id !== selected)];
  }
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader
        title="Flashcards"
        description="Turn a reading into short prompts. Review each card when it’s due."
      />
      <div className="space-y-6">
        <Summary data={data} />
        {pdfs instanceof Response ? (
          <p role="alert">Couldn’t load study materials. Please refresh.</p>
        ) : documents.length ? (
          <Generator key={documents[0].id} documents={documents} configured={claudeConfigured()} />
        ) : (
          <Card className="items-start px-6">
            <h2 className="text-xl">Start with a reading</h2>
            <p className="text-sm text-muted-foreground">
              Upload a PDF with selectable text. Once processed, it will appear here.
            </p>
            <Button asChild>
              <Link href="/library">Open My Library</Link>
            </Button>
          </Card>
        )}
        <nav
          aria-label="Study material pages"
          className="mt-3 flex gap-5 text-sm text-accent-foreground"
        >
          {group > 1 && <Link href={`/flashcards?pdfPage=${group - 1}`}>Newer PDFs</Link>}
          {!(pdfs instanceof Response) && pdfs.more && (
            <Link href={`/flashcards?pdfPage=${group + 1}`}>Older PDFs</Link>
          )}
        </nav>
        {data && <DeckLibrary decks={data.decks} />}
      </div>
    </div>
  );
}
