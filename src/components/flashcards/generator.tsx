"use client";
import { useAiDemo } from "@/components/ai-demo";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Layers, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import type { Preview } from "@/lib/flashcards/schema";
import { submit, useCardAction } from "./actions";

type Source = { id: string; title: string };
type Signed = { preview: Preview; proof: string };
const select =
  "mt-1.5 h-11 w-full rounded-lg border border-input bg-background px-3 font-normal shadow-control";

export function Generator({ documents, configured }: { documents: Source[]; configured: boolean }) {
  const { adultDemo, confirmation } = useAiDemo();
  const router = useRouter();
  const [draft, setDraft] = useState<Signed>();
  const [topic, setTopic] = useState(false);
  const { run, busy, error, transition, clearError } = useCardAction();
  function generate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!adultDemo) return;
    const form = new FormData(event.currentTarget);
    const settings = {
      count: Number(form.get("count")),
      difficulty: form.get("difficulty"),
      kind: form.get("kind"),
      focus: form.get("focus"),
      topic: form.get("topic") ?? "",
    };
    void run(async () =>
      setDraft(
        await submit<Signed>({
          action: "generate",
          adultDemo,
          document: form.get("document"),
          settings,
        }),
      ),
    );
  }
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const title = new FormData(event.currentTarget).get("title");
    void run(async () => {
      const { id } = await submit<{ id: string }>({ action: "save", title, ...draft });
      transition(() => {
        router.push(`/flashcards/${id}`);
        router.refresh();
      });
    });
  }
  return (
    <Card className="gap-4 p-5 sm:p-6">
      <h2 className="flex items-center gap-2 text-xl">
        <Layers className="size-5 text-primary" />
        {draft ? "Check your cards" : "Create a deck"}
      </h2>
      <form hidden={!!draft} onSubmit={generate}>
        <fieldset disabled={busy} className="grid min-w-0 gap-4 text-sm font-medium sm:grid-cols-2">
          <label className="min-w-0 sm:col-span-2">
            Source PDF
            <select name="document" className={select}>
              {documents.map((pdf) => (
                <option key={pdf.id} value={pdf.id}>
                  {pdf.title}
                </option>
              ))}
            </select>
          </label>
          <label>
            Cards
            <select className={select} name="count">
              {[10, 20, 30, 50].map((n) => (
                <option key={n} value={n}>
                  {n} cards
                </option>
              ))}
            </select>
          </label>
          <label>
            Difficulty
            <select className={select} name="difficulty">
              {["Mixed", "Easy", "Medium", "Hard"].map((d) => (
                <option key={d} value={d.toLowerCase()}>
                  {d}
                </option>
              ))}
            </select>
          </label>
          <label className="min-w-0">
            Card type
            <select className={select} name="kind">
              <option value="mixed">Mixed types</option>
              <option value="concept">Concept and definition</option>
              <option value="question">Question and answer</option>
              <option value="formula">Formula and explanation</option>
            </select>
          </label>
          <label className="min-w-0">
            Focus
            <select
              className={select}
              name="focus"
              onChange={(e) => setTopic(e.target.value === "topic")}
            >
              <option value="entire">Entire document</option>
              <option value="important">Important concepts</option>
              <option value="exam">Exam preparation</option>
              <option value="topic">Specific topic or chapter</option>
            </select>
          </label>
          {topic && (
            <label className="sm:col-span-2">
              Topic or chapter
              <Input
                className="mt-1.5"
                name="topic"
                required
                minLength={2}
                maxLength={100}
                placeholder="Use a heading from the PDF"
              />
            </label>
          )}
          {configured && confirmation}
          <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
            <Button disabled={!configured || !adultDemo || busy}>
              {busy && <LoaderCircle className="animate-spin" />}
              {busy ? "Generating flashcards…" : "Generate flashcards"}
            </Button>
            <p role="status" className="text-xs font-normal text-muted-foreground">
              {!configured
                ? "AI generation is unavailable. You can still review saved decks."
                : busy
                  ? "Checking answers against the PDF. Larger decks can take a few minutes."
                  : "Gemini receives selected PDF passages. Preview the cards before saving."}
            </p>
          </div>
        </fieldset>
      </form>
      {draft && (
        <form onSubmit={save} className="space-y-4">
          <p role="status" className="text-sm text-muted-foreground">
            {draft.preview.cards.length} cards · AI can make mistakes. Check the answers against the
            excerpts.
          </p>
          <label className="block text-sm font-medium">
            Deck title
            <Input
              className="mt-1.5"
              name="title"
              required
              maxLength={100}
              defaultValue={documents
                .find((d) => d.id === draft.preview.document)
                ?.title.slice(0, 100)}
            />
          </label>
          <ol
            aria-label="Card preview"
            tabIndex={0}
            className="max-h-[50vh] divide-y overflow-y-auto rounded-xl border bg-background px-4 text-sm [overflow-wrap:anywhere]"
          >
            {draft.preview.cards.map((c, i) => (
              <li key={c.id} className="space-y-2 py-4">
                <p className="text-xs font-medium text-accent-foreground">
                  {i + 1} · {c.topic} · {c.kind} · {c.difficulty}
                </p>
                <h3 className="text-base">{c.front}</h3>
                <p className="whitespace-pre-wrap leading-6">{c.back}</p>
                <details className="text-xs leading-5 text-muted-foreground">
                  <summary className="cursor-pointer">
                    Source {c.page && "· Page " + c.page}
                  </summary>
                  <blockquote>{c.quote}</blockquote>
                </details>
              </li>
            ))}
          </ol>
          <div className="flex flex-wrap gap-2">
            <Button disabled={busy}>{busy ? "Saving…" : "Save and study"}</Button>
            <Button
              type="button"
              variant="ghost"
              disabled={busy}
              onClick={() => {
                clearError();
                setDraft(undefined);
              }}
            >
              Discard preview
            </Button>
          </div>
        </form>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </Card>
  );
}
