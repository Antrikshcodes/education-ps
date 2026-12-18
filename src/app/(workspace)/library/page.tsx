import Link from "next/link";
import { MaterialBrowser } from "@/components/dashboard/material-browser";
import { PageHeader } from "@/components/layout/page-header";
import { RefreshLibrary } from "@/components/library/controls";
import { Documents } from "@/components/library/documents";
import { UploadZone } from "@/components/library/upload-zone";
import { documentFields } from "@/lib/documents/pdf";
import { requireViewer } from "@/lib/viewer";
import { serverClient } from "@/lib/supabase/server";

export const metadata = { title: "Library" };

export default async function LibraryPage({ searchParams }: PageProps<"/library">) {
  const viewer = await requireViewer();
  const client = await serverClient("read");
  const value = Number((await searchParams).page);
  const page = Number.isSafeInteger(value) && value > 0 && value <= 100000 ? value : 1;
  const result = await client
    ?.from("documents")
    .select(documentFields, { count: "exact" })
    .eq("user_id", viewer.id)
    .order("created_at", { ascending: false })
    .order("id")
    .range((page - 1) * 20, page * 20 - 1);
  const count = result?.count ?? 0;
  return (
    <>
      <PageHeader
        title="My Library"
        description="Your private PDFs and extracted text."
        action={<RefreshLibrary />}
      />
      <UploadZone />
      <section className="mt-8 space-y-4">
        <h2 className="text-xl">
          Your documents{" "}
          {result?.data && <span className="ml-1 text-muted-foreground">({count})</span>}
        </h2>
        {!result?.data ? (
          <p role="alert" className="text-sm text-destructive">
            Couldn’t load your documents. Refresh to try again.
          </p>
        ) : page > 1 && !result.data.length ? (
          <Link href="/library" className="text-primary">
            Return to the first page
          </Link>
        ) : (
          <Documents items={result.data} />
        )}
        {(page > 1 || count > 20) && (
          <nav
            aria-label="Document pages"
            className="flex gap-6 text-sm font-medium text-accent-foreground"
          >
            {page > 1 && <Link href={`/library?page=${page - 1}`}>Previous</Link>}
            {page * 20 < count && <Link href={`/library?page=${page + 1}`}>Next</Link>}
          </nav>
        )}
      </section>
      <details className="mt-8">
        <summary className="mb-4 text-lg font-semibold">Sample study materials</summary>
        <MaterialBrowser />
      </details>
    </>
  );
}
