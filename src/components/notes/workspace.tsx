"use client";
import { useAiDemo } from "@/components/ai-demo";
import { requestJSON } from "@/lib/request";

import { useEffect, useState } from "react";
import { BookOpen, Check, LoaderCircle, RotateCw, Save, Sparkles } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { styles, styleSchema, type Draft, type Style, type Version } from "@/lib/notes/schema";
import dynamic from "next/dynamic";

const NotesViewer = dynamic(() => import("./viewer").then((module) => module.NotesViewer), {
  loading: () => (
    <p role="status" className="text-sm text-muted-foreground">
      Opening notes…
    </p>
  ),
});

type HistoryPage = { versions: Version[]; more: boolean };
type Activity = "Generating notes" | "Saving notes" | "Opening notes" | "Loading versions";
function GenerationTime() {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const start = Date.now();
    const timer = window.setInterval(
      () => setSeconds(Math.floor((Date.now() - start) / 1000)),
      1000,
    );
    return () => window.clearInterval(timer);
  }, []);
  return (
    <span aria-hidden="true" className="ml-auto shrink-0 tabular-nums">
      {seconds}s
    </span>
  );
}

export function NotesWorkspace({ id, configured }: { id: string; configured: boolean }) {
  const { adultDemo, confirmation } = useAiDemo();
  const path = `/api/documents/${id}/notes`;
  const [style, setStyle] = useState<Style>("concise");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [history, setHistory] = useState<HistoryPage>({ versions: [], more: false });
  const [busy, setBusy] = useState<Activity | null>("Loading versions");
  const [error, setError] = useState("");
  const [historyError, setHistoryError] = useState(false);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let current = true;
    requestJSON<HistoryPage>(path)
      .then((result) => {
        if (current) setHistory(result);
      })
      .catch(() => {
        if (current) setHistoryError(true);
      })
      .finally(() => {
        if (current) setBusy(null);
      });
    return () => {
      current = false;
    };
  }, [path]);

  async function run(label: Activity, work: () => Promise<void>) {
    if (busy) return;
    if (
      draft &&
      !saved &&
      (label === "Generating notes" || label === "Opening notes") &&
      !window.confirm("Replace this unsaved draft? Save it first if you want to keep it.")
    )
      return;
    setBusy(label);
    setError("");
    setNotice("");
    try {
      await work();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Please try again.");
    } finally {
      setBusy(null);
    }
  }

  function generate() {
    if (!adultDemo) return;
    void run("Generating notes", async () => {
      const next = await requestJSON<Draft>(
        path,
        { action: "generate", adultDemo, style },
        { timeout: 190000 },
      );
      setDraft(next);
      setSaved(null);
      setNotice("Draft ready. Save it to reopen it later.");
    });
  }
  function save() {
    if (!draft || saved) return;
    void run("Saving notes", async () => {
      const { version } = await requestJSON<{ version: Version }>(path, {
        action: "save",
        ...draft,
      });
      setHistory((prev) => ({ ...prev, versions: [version, ...prev.versions] }));
      setSaved(version.id);
      setNotice("Saved to this document.");
    });
  }
  function open(note: string) {
    void run("Opening notes", async () => {
      const next = await requestJSON<Draft>(path + "?note=" + note);
      setSaved(note);
      setDraft(next);
      setStyle(next.style);
    });
  }
  function loadMore() {
    void run("Loading versions", async () => {
      const next = await requestJSON<HistoryPage>(path + "?offset=" + history.versions.length);
      setHistory({ versions: [...history.versions, ...next.versions], more: next.more });
      setHistoryError(false);
    });
  }

  return (
    <div className="min-w-0 space-y-6">
      <Card className="gap-5 p-5 sm:p-6">
        <fieldset disabled={!!busy}>
          <legend className="mb-3 font-semibold">Choose a notes style</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            {styleSchema.options.map((key) => (
              <label
                key={key}
                className={cn(
                  "flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition-colors focus-within:ring-2 focus-within:ring-ring",
                  style === key ? "border-primary bg-accent/60" : "hover:bg-muted",
                )}
              >
                <input
                  className="mt-1 shrink-0 accent-primary"
                  type="radio"
                  name="style"
                  checked={style === key}
                  onChange={() => setStyle(key)}
                />
                <span className="space-y-1 text-sm">
                  <span className="block font-semibold">{styles[key].label}</span>
                  <span className="block text-muted-foreground">{styles[key].description}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        {configured && confirmation}
        <div className="flex flex-wrap items-center gap-3">
          <Button disabled={!!busy || !configured || !adultDemo} onClick={generate}>
            {draft ? <RotateCw /> : <Sparkles />}
            {draft ? "Regenerate notes" : "Generate notes"}
          </Button>
          <p className="max-w-md text-xs leading-5 text-muted-foreground">
            {configured
              ? "Generating sends this PDF’s title and extracted text to Google Gemini. Only saved versions stay in your library."
              : "AI generation is unavailable. Please try again later or contact support. Saved notes remain available."}
          </p>
        </div>
      </Card>

      <section className="flex flex-wrap items-center gap-3">
        <label htmlFor="versions" className="flex items-center gap-2 text-sm font-medium">
          <BookOpen className="size-4" />
          Saved notes
        </label>
        {history.versions.length ? (
          <select
            id="versions"
            className="h-10 min-w-0 max-w-full flex-1 rounded-lg border bg-card px-3 text-sm"
            value={saved ?? ""}
            disabled={!!busy}
            onChange={(e) => open(e.target.value)}
          >
            <option value="" disabled>
              Open a saved version
            </option>
            {history.versions.map((v) => (
              <option key={v.id} value={v.id}>
                {styles[v.style].label} · {new Date(v.created_at).toLocaleString()} · {v.title}
              </option>
            ))}
          </select>
        ) : (
          <span className="text-sm text-muted-foreground">
            {historyError ? "Couldn’t load saved versions." : busy ? "" : "No saved versions yet."}
          </span>
        )}
        {(history.more || historyError) && (
          <Button variant="outline" size="sm" onClick={loadMore} disabled={!!busy}>
            {historyError ? "Retry" : "Load older versions"}
          </Button>
        )}
      </section>

      <div role="status" className="text-sm text-accent-foreground empty:hidden">
        {busy ? (
          <div className="flex items-center gap-3 rounded-lg bg-accent p-4">
            <LoaderCircle className="size-5 shrink-0 motion-safe:animate-spin" />
            <div>
              {busy}…{" "}
              {busy === "Generating notes" &&
                "Gemini is reviewing the source. Longer PDFs may take a few minutes."}
            </div>
            {busy === "Generating notes" && <GenerationTime />}
          </div>
        ) : (
          notice
        )}
      </div>
      {error && (
        <p
          role="alert"
          className="rounded-lg border border-destructive/20 p-4 text-sm text-destructive"
        >
          {error}
        </p>
      )}
      {draft && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-5">
            <p className="text-sm font-medium">
              {styles[draft.style].label} · {saved ? "Saved version" : "Unsaved draft"}
            </p>
            <Button disabled={!!busy || !!saved} onClick={save} variant="outline">
              {saved ? <Check /> : <Save />}
              {saved ? "Saved" : "Save notes"}
            </Button>
          </div>
          <NotesViewer id={id} notes={draft.notes} />
        </>
      )}
    </div>
  );
}
