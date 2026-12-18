import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { RefreshLibrary } from "@/components/library/controls";
import { NotesWorkspace } from "@/components/notes/workspace";
import { claudeConfigured } from "@/lib/ai/claude";
import { serverClient } from "@/lib/supabase/server";
import { requireViewer } from "@/lib/viewer";

export const metadata = { title: "Study notes" };

export default async function NotesPage({ params }: PageProps<"/library/[slug]/notes">) {
  const viewer = await requireViewer();
  const { slug } = await params;
  if (!z.uuid().safeParse(slug).success) notFound();
  const client = await serverClient("read");
  const result = await client
    ?.from("documents")
    .select("id,title,status")
    .eq("user_id", viewer.id)
    .eq("id", slug)
    .maybeSingle();
  if (!result || result.error)
    return (
      <section>
        <h1 className="mb-4 text-xl">Couldn’t open this PDF</h1>
        <RefreshLibrary />
      </section>
    );
  if (!result.data) notFound();
  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <Link
        href={`/library/${slug}`}
        className="inline-flex max-w-full items-center gap-2 text-sm font-medium text-accent-foreground hover:underline"
      >
        <ArrowLeft className="size-4 shrink-0" />
        <span className="truncate">{result.data.title}</span>
      </Link>
      <h1 className="text-3xl">Study notes</h1>
      {result.data.status === "ready" ? (
        <NotesWorkspace key={slug} id={slug} configured={claudeConfigured()} />
      ) : (
        <p>Open the document to check its status. Notes need a PDF with extracted text.</p>
      )}
    </div>
  );
}
