import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { PageHeader } from "@/components/layout/page-header";
import { QuizHistory } from "@/components/quiz/history";
import { QuizSetup } from "@/components/quiz/setup";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { requireViewer } from "@/lib/viewer";
import { serverClient } from "@/lib/supabase/server";
import { geminiConfigured } from "@/lib/ai/gemini";
import { library } from "@/lib/tutor/store";
import { summaryFields } from "@/lib/quiz/store";

export const metadata = { title: "Quizzes" };
function pageNumber(value: unknown) {
  const page = Number(value);
  return Number.isInteger(page) && page >= 1 && page <= 100000 ? page : 1;
}

export default async function QuizzesPage({ searchParams }: PageProps<"/quizzes">) {
  const viewer = await requireViewer();
  const client = await serverClient("read");
  const query = await searchParams;
  const page = pageNumber(query.page);
  const group = pageNumber(query.pdfPage);
  const selected = query.document;
  if (selected !== undefined && !z.uuid().safeParse(selected).success) notFound();
  if (!client) return null;
  const [pdfs, attempts] = await Promise.all([
    library({ client, owner: viewer.id }, (group - 1) * 30),
    client
      .from("quiz_sessions")
      .select(summaryFields)
      .eq("user_id", viewer.id)
      .not("settings", "is", null)
      .order("created_at", { ascending: false })
      .order("id")
      .range((page - 1) * 10, page * 10),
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
        title="Quizzes"
        description="Test your understanding of a PDF, then review each answer with the source."
      />
      {pdfs instanceof Response ? (
        <p role="alert">Couldn’t load study materials. Please refresh.</p>
      ) : documents.length ? (
        <QuizSetup key={documents[0].id} documents={documents} configured={geminiConfigured()} />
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
        {group > 1 && <Link href={`/quizzes?pdfPage=${group - 1}`}>Newer PDFs</Link>}
        {!(pdfs instanceof Response) && pdfs.more && (
          <Link href={`/quizzes?pdfPage=${group + 1}`}>Older PDFs</Link>
        )}
      </nav>
      <section id="history" className="mt-8 space-y-4">
        <h2 className="text-xl">Quiz history</h2>
        <QuizHistory items={attempts.data?.slice(0, 10) ?? null} />
        <nav aria-label="Quiz history pages" className="flex gap-5 text-sm text-accent-foreground">
          {page > 1 && <Link href={`/quizzes?page=${page - 1}#history`}>Newer quizzes</Link>}
          {(attempts.data?.length ?? 0) > 10 && (
            <Link href={`/quizzes?page=${page + 1}#history`}>Older quizzes</Link>
          )}
        </nav>
      </section>
    </div>
  );
}
