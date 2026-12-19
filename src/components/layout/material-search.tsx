"use client";

import { FileText, Search, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Input } from "@/components/ui/input";
import { requestJSON } from "@/lib/request";
import { statusLabels } from "@/lib/documents/pdf";
import { searchMaterials } from "@/lib/materials";

type Hit = { id: string; title: string; status: string };
type Lookup = { term: string; documents: Hit[]; failed?: boolean };
export function MaterialSearch() {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const [lookup, setLookup] = useState<Lookup>();
  const term = query.trim();
  const samples = searchMaterials(term);
  const waiting = !!term && lookup?.term !== term;
  const results = term && lookup?.term === term ? lookup.documents : [];
  useEffect(() => {
    if (!open || !term) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const { documents } = await requestJSON<{ documents: Hit[] }>(
          "/api/documents/search",
          { query: term },
          { signal: controller.signal, timeout: 8000 },
        );
        if (!controller.signal.aborted) setLookup({ term, documents });
      } catch {
        if (!controller.signal.aborted) setLookup({ term, documents: [], failed: true });
      }
    }, 220);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [open, term]);

  useEffect(() => {
    function focusSearch(event: KeyboardEvent) {
      if (document.querySelector('[role="dialog"],dialog[open]')) return;
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        input.current?.focus();
        input.current?.select();
        setOpen(true);
      }
    }
    document.addEventListener("keydown", focusSearch);
    return () => document.removeEventListener("keydown", focusSearch);
  }, []);

  function dismiss() {
    setOpen(false);
    setQuery("");
    input.current?.blur();
  }

  return (
    <form
      role="search"
      className="relative min-w-0 flex-1 sm:max-w-sm"
      onSubmit={(event) => {
        event.preventDefault();
        const slug = results[0]?.id ?? samples[0]?.slug;
        if (!open || waiting || !slug) return;
        router.push(`/library/${slug}`);
        dismiss();
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(event) => {
        if (open && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
          event.preventDefault();
          const links = Array.from(event.currentTarget.querySelectorAll("a"));
          const index = links.findIndex((link) => link === event.target);
          const next =
            index < 0 && event.key === "ArrowUp"
              ? links.length - 1
              : index + (event.key === "ArrowDown" ? 1 : -1);
          (links[next] ?? input.current)?.focus();
        }
        if (event.key === "Escape") {
          input.current?.focus();
          setOpen(false);
        }
      }}
    >
      <Search className="pointer-events-none absolute top-1/2 left-3.5 size-[17px] -translate-y-1/2 text-muted-foreground" />
      <Input
        ref={input}
        aria-label="Search study materials"
        type="search"
        placeholder="Search your PDFs…"
        maxLength={80}
        className="h-10 border-border bg-muted/80 pr-12 pl-10 shadow-none [&::-webkit-search-cancel-button]:hidden"
        value={query}
        onChange={(event) => {
          setLookup(undefined);
          setQuery(event.target.value);
          setOpen(true);
        }}
        onClick={() => setOpen(true)}
        onFocus={() => setOpen(true)}
      />
      {query ? (
        <button
          type="button"
          aria-label="Clear search"
          onMouseDown={(event) => event.preventDefault()}
          className="absolute top-0 right-0 grid size-10 place-items-center"
          onClick={() => {
            setQuery("");
            input.current?.focus();
            setOpen(true);
          }}
        >
          <X className="size-4" />
        </button>
      ) : (
        <kbd className="pointer-events-none absolute top-1/2 right-3 hidden -translate-y-1/2 rounded border bg-white px-1.5 py-0.5 font-sans text-xs text-muted-foreground sm:block">
          ⌘ K
        </kbd>
      )}
      {open && (
        <div className="absolute top-full right-0 z-30 mt-2 max-h-[55dvh] w-full overflow-auto rounded-xl border bg-white p-2 shadow-lg">
          <p className="px-2 py-2 text-xs font-medium text-muted-foreground" role="status">
            {!term
              ? "Search by title or filename"
              : waiting
                ? "Searching your library…"
                : lookup?.failed
                  ? "Search unavailable. Open My Library to browse."
                  : results.length
                    ? "Your PDFs"
                    : "No matching PDFs"}
          </p>
          {results.map((item) => (
            <Link
              key={item.id}
              href={`/library/${item.id}`}
              prefetch={false}
              onMouseDown={(e) => e.preventDefault()}
              onClick={dismiss}
              className="flex min-h-11 items-center gap-3 rounded-lg p-2 text-sm hover:bg-muted focus-visible:bg-muted"
            >
              <FileText className="size-4 shrink-0 text-primary" />
              <span className="min-w-0 truncate">{item.title}</span>
              <span className="ml-auto text-xs text-muted-foreground">
                {statusLabels[item.status]}
              </span>
            </Link>
          ))}
          {!waiting && samples.length > 0 && (
            <p className="border-t px-2 py-2 text-xs font-medium text-muted-foreground">
              Sample study materials
            </p>
          )}
          {!waiting &&
            samples.map((item) => (
              <Link
                prefetch={false}
                key={item.slug}
                href={`/library/${item.slug}`}
                onMouseDown={(event) => event.preventDefault()}
                onClick={dismiss}
                className="flex items-center gap-3 rounded-lg p-2 text-sm hover:bg-muted focus-visible:bg-muted"
              >
                <FileText className="size-4 shrink-0 text-primary" />
                <div>
                  {item.title}
                  <p className="mt-0.5 text-xs text-muted-foreground">{item.course}</p>
                </div>
              </Link>
            ))}
        </div>
      )}
    </form>
  );
}
