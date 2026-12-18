import Link from "next/link";
import { FileText, Files } from "lucide-react";
import { Card } from "@/components/ui/card";
import { DeleteDocument } from "./controls";
import { fileSize, statusLabels, type LibraryDocument } from "@/lib/documents/pdf";
import { cn } from "@/lib/utils";

export function DocumentInfo({ item }: { item: LibraryDocument }) {
  return (
    <div className="min-w-0 flex-1">
      <p className="truncate text-sm text-muted-foreground" title={item.original_filename}>
        {item.original_filename}
      </p>
      <p className="mt-1 text-xs leading-5 text-muted-foreground">
        {fileSize(item.file_size)} ·{" "}
        {item.page_count
          ? item.page_count + (item.page_count === 1 ? " page" : " pages")
          : "Pages unknown"}{" "}
        ·{" "}
        {new Date(item.created_at).toLocaleDateString("en-GB", {
          dateStyle: "medium",
          timeZone: "UTC",
        })}
      </p>
      <span
        className={cn(
          "mt-2 inline-flex rounded-full px-2.5 py-1 text-xs font-medium",
          item.status === "ready"
            ? "bg-teal-50 text-teal-800"
            : item.status === "failed"
              ? "bg-rose-50 text-destructive"
              : "bg-accent text-accent-foreground",
        )}
      >
        {statusLabels[item.status] ?? item.status}
      </span>
      {item.processing_error && (
        <p className="mt-2 text-sm text-destructive">{item.processing_error}</p>
      )}
    </div>
  );
}

export function Documents({ items }: { items: LibraryDocument[] }) {
  if (!items.length)
    return (
      <Card className="items-center gap-2 px-6 py-10 text-center">
        <Files className="mb-2 size-7 text-primary" />
        <h3 className="text-lg">Your library is ready</h3>
        <p className="max-w-md text-sm text-muted-foreground">
          Add your first lecture slides or reading. Your private PDFs and their text will appear
          here.
        </p>
      </Card>
    );
  return (
    <Card className="px-5 py-1">
      <ul className="divide-y">
        {items.map((item) => (
          <li key={item.id} className="flex items-start gap-3 py-5 sm:gap-4">
            <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-rose-50 text-rose-700">
              <FileText className="size-5" />
            </span>
            <div className="min-w-0 flex-1">
              <Link
                href={`/library/${item.id}`}
                prefetch={false}
                className="mb-1 block truncate font-semibold hover:text-primary"
                title={item.title}
              >
                {item.title}
              </Link>
              <DocumentInfo item={item} />
              <Link
                href={`/library/${item.id}`}
                prefetch={false}
                className="mt-3 inline-block text-sm font-medium text-accent-foreground hover:underline"
              >
                {item.status === "ready" ? "View extracted text" : "Open details"}
              </Link>
            </div>
            <DeleteDocument id={item.id} title={item.title} />
          </li>
        ))}
      </ul>
    </Card>
  );
}
