import Link from "next/link";
import { FileText, Presentation, NotebookText } from "lucide-react";
import type { Material } from "@/lib/demo";
import { cn } from "@/lib/utils";
import { MaterialActions } from "./material-actions";

const files = {
  PDF: { icon: FileText, tone: "bg-rose-50 text-rose-700" },
  PPTX: { icon: Presentation, tone: "bg-orange-50 text-orange-700" },
  DOCX: { icon: NotebookText, tone: "bg-blue-50 text-blue-700" },
};

export function MaterialList({ items }: { items: readonly Material[] }) {
  return (
    <ul className="divide-y">
      {items.map((item) => {
        const { icon: Icon, tone } = files[item.type];
        return (
          <li
            key={item.slug}
            className="flex items-center gap-2 py-3 first:pt-0 last:pb-0 sm:gap-3"
          >
            <Link
              href={`/library/${item.slug}`}
              className="group flex min-w-0 flex-1 items-center gap-3"
            >
              <span className={cn("grid size-10 shrink-0 place-items-center rounded-lg", tone)}>
                <Icon className="size-5" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-medium transition-colors group-hover:text-primary">
                  {item.title}
                </p>
                <p className="mt-1 text-xs leading-5 text-muted-foreground">
                  {item.type} · {item.course}
                  <span className="sm:hidden"> · Uploaded {item.uploaded}</span>
                </p>
              </div>
            </Link>
            <span className="hidden shrink-0 text-xs text-muted-foreground sm:inline">
              Uploaded {item.uploaded}
            </span>
            <MaterialActions item={item} />
          </li>
        );
      })}
    </ul>
  );
}
