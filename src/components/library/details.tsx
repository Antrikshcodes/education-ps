import {
  ArrowLeft,
  Download,
  BookOpen,
  MessageCircleMore,
  ClipboardCheck,
  Layers,
} from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireViewer } from "@/lib/viewer";
import { serverClient } from "@/lib/supabase/server";
import { documentFields } from "@/lib/documents/pdf";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ReadingMarker } from "./reading-marker";
import { DocumentInfo } from "./documents";
import { DeleteDocument, RefreshLibrary } from "./controls";

export async function DocumentDetails({ id, page }: { id: string; page: number }) {
  const viewer = await requireViewer();
  const client = await serverClient("read");
  const result = await client
    ?.from("documents")
    .select(`${documentFields},extracted_text`)
    .eq("user_id", viewer.id)
    .eq("id", id)
    .maybeSingle();
  if (!result || result.error)
    return (
      <section>
        <h1 className="mb-4 text-2xl">Couldn’t load this document</h1>
        <RefreshLibrary />
      </section>
    );
  if (!result.data) notFound();
  const item = result.data;
  const pages = (item.extracted_text as string | null)?.split("\f");
  const current = pages && Number.isInteger(page) && page >= 1 && page <= pages.length ? page : 1;
  return (
    <article className="mx-auto max-w-3xl space-y-6">
      <Link
        href="/library"
        className="inline-flex items-center gap-2 text-sm font-medium text-accent-foreground hover:underline"
      >
        <ArrowLeft className="size-4" />
        My Library
      </Link>
      <h1 className="text-3xl [overflow-wrap:anywhere]">{item.title}</h1>
      <DocumentInfo item={item} />
      <div className="flex flex-wrap gap-3">
        {item.status === "ready" && pages && (
          <Button asChild>
            <Link href={`/library/${id}/notes`}>
              <BookOpen /> Study notes
            </Link>
          </Button>
        )}
        {item.status === "ready" && pages && (
          <Button asChild variant="outline">
            <Link prefetch={false} href={`/ai-tutor?document=${id}`}>
              <MessageCircleMore />
              Ask AI Tutor
            </Link>
          </Button>
        )}
        {item.status === "ready" && pages && (
          <Button asChild variant="outline">
            <Link prefetch={false} href={`/quizzes?document=${id}`}>
              <ClipboardCheck />
              Create quiz
            </Link>
          </Button>
        )}
        {item.status === "ready" && pages && (
          <Button asChild variant="outline">
            <Link prefetch={false} href={`/flashcards?document=${id}`}>
              <Layers />
              Create flashcards
            </Link>
          </Button>
        )}
        {item.status !== "pending" && (
          <Button asChild variant="outline">
            <a href={`/api/documents/${id}`}>
              <Download /> Download PDF
            </a>
          </Button>
        )}
        <RefreshLibrary />
        <DeleteDocument id={id} title={item.title} detail />
      </div>
      {pages ? (
        <Card className="p-4 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl">Extracted text</h2>
            <span className="text-sm text-muted-foreground">
              Page {current} of {pages.length}
            </span>
          </div>
          <p className="leading-7 whitespace-pre-wrap [overflow-wrap:anywhere]">
            {pages[current - 1] || "No selectable text on this page."}
          </p>
          {item.status === "ready" && item.page_count === pages.length && (
            <ReadingMarker key={id + ":" + current} id={id} page={current} pages={pages.length} />
          )}
          <nav
            aria-label="PDF pages"
            className="flex flex-wrap justify-between gap-4 border-t pt-4 [&_a]:py-2 text-sm font-medium text-accent-foreground"
          >
            {current > 1 && (
              <Link prefetch={false} href={`/library/${id}?page=${current - 1}`}>
                Previous page
              </Link>
            )}
            {current < pages.length && (
              <Link
                className="ml-auto"
                prefetch={false}
                href={`/library/${id}?page=${current + 1}`}
              >
                Next page
              </Link>
            )}
          </nav>
        </Card>
      ) : (
        !item.processing_error && (
          <p role="status" className="text-sm text-muted-foreground">
            Text isn’t available yet. Refresh to check the latest status.
          </p>
        )
      )}
    </article>
  );
}
