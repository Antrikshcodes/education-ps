import { FileText } from "lucide-react";
import type { Material } from "@/lib/demo";

export function MaterialList({ items }: { items: readonly Material[] }) {
  return (
    <ul className="divide-y">
      {items.map(({ title, course, pages, lastRead }) => (
        <li key={title} className="flex items-center gap-3 py-4 first:pt-0 last:pb-0">
          <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-accent text-primary">
            <FileText className="size-5" />
          </span>
          <div className="grow">
            <p className="text-sm font-medium">{title}</p>
            <p className="mt-1 text-xs leading-5 text-muted-foreground">
              {course} · {pages} pages
            </p>
          </div>
          <span className="shrink-0 text-xs text-muted-foreground">{lastRead}</span>
        </li>
      ))}
    </ul>
  );
}
