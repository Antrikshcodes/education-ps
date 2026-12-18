import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { notFound } from "next/navigation";
import { z } from "zod";
import { Runner } from "@/components/quiz/runner";
import { requireViewer } from "@/lib/viewer";
import { loadQuiz, publicAttempt } from "@/lib/quiz/store";

export const metadata = { title: "Quiz attempt" };

export default async function AttemptPage({ params }: PageProps<"/quizzes/[id]">) {
  const viewer = await requireViewer();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const stored = await loadQuiz(viewer.id, id);
  if (stored instanceof Response) {
    if (stored.status === 404) notFound();
    return (
      <section>
        <h1>Quiz unavailable</h1>
        <p role="alert">Check quiz storage and reload this page.</p>
      </section>
    );
  }
  const attempt = publicAttempt(stored.row);
  return (
    <article className="mx-auto max-w-3xl space-y-5">
      <Link
        href="/quizzes"
        className="inline-flex items-center gap-2 text-sm font-medium text-accent-foreground hover:underline"
      >
        <ArrowLeft className="size-4" />
        All quizzes
      </Link>
      <div className="[overflow-wrap:anywhere]">
        <h1 className="text-2xl sm:text-3xl">{attempt.title}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{attempt.document_title}</p>
      </div>
      <Runner key={id} initial={attempt} />
    </article>
  );
}
