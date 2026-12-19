"use client";
import { useAiDemo } from "@/components/ai-demo";
import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowUp, FileText, LoaderCircle, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import { askTutor, lookup } from "@/lib/tutor/client";
import type { Message, Pdf, Session } from "@/lib/tutor/types";
import { HistoryPanel } from "./history";
import { Question, Reply, Starters } from "./transcript";

function tutorError(e: unknown) {
  if (e instanceof Error && e.name === "Error") return e.message;
  return "Connection interrupted. Check your conversation before trying again.";
}

type Documents = { documents: Pdf[]; more: boolean };
type Conversations = { sessions: Session[]; more: boolean };
type Transcript = { messages: Message[]; more: boolean };
type Props = { library: Documents; pdf: Pdf; initial: Conversations; configured: boolean };

export function TutorWorkspace({ library, pdf, initial, configured }: Props) {
  const { adultDemo, confirmation } = useAiDemo();
  const router = useRouter();
  const [switching, navigate] = useTransition();
  const [docs, setDocs] = useState(library);
  const [history, setHistory] = useState(initial);
  const [chat, setChat] = useState<string | null>(null);
  const [thread, setThread] = useState<Transcript>({ messages: [], more: false });
  const [draft, setDraft] = useState("");
  const [pending, setPending] = useState("");
  const [partial, setPartial] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [failed, setFailed] = useState("");
  const [reload, setReload] = useState<string | null>(null);
  const controller = useRef<AbortController | null>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const feed = useRef<HTMLDivElement>(null);
  const locked = busy || switching;
  const document = pdf.id;
  const choices = docs.documents.some((d) => d.id === document)
    ? docs.documents
    : [pdf, ...docs.documents];
  useEffect(() => () => controller.current?.abort(), []);

  function scrollToEnd() {
    requestAnimationFrame(() => {
      if (feed.current) feed.current.scrollTop = feed.current.scrollHeight;
    });
  }
  function choose(text: string) {
    setDraft(text);
    input.current?.focus();
  }
  async function run(task: () => Promise<void>) {
    if (locked) return;
    setBusy(true);
    setError("");
    setFailed("");
    try {
      await task();
    } catch (e) {
      setError(tutorError(e));
    } finally {
      setBusy(false);
    }
  }
  async function load(session: string | null, older = false) {
    const offset = older ? thread.messages.length : 0;
    const next = session
      ? await lookup<Transcript>({ document, session, offset: String(offset) })
      : { messages: [], more: false };
    setChat(session);
    setThread(older ? { messages: [...next.messages, ...thread.messages], more: next.more } : next);
    if (!older) {
      setDraft("");
      setReload(null);
      scrollToEnd();
    }
  }

  async function send(question: string) {
    if (!question || !adultDemo || !configured || locked || reload) return;
    await run(async () => {
      const stop = new AbortController();
      controller.current = stop;
      setPending(question);
      setPartial("");
      setDraft("");
      scrollToEnd();
      try {
        const result = await askTutor(
          {
            adultDemo,
            document,
            session: chat,
            previous: thread.messages.at(-1)?.id ?? null,
            question,
          },
          stop.signal,
          (text) => {
            setPartial((prev) => (prev ? prev + "\n\n" + text : text));
            const el = feed.current;
            if (el && el.scrollHeight - el.scrollTop - el.clientHeight < 120) scrollToEnd();
          },
        );
        controller.current = null;
        // A confirmed save must never turn into a second paid generation if
        // the subsequent history refresh fails.
        setReload(result.session);
        try {
          const [latest, saved] = await Promise.all([
            lookup<Transcript>({ document, session: result.session }),
            lookup<Conversations>({ document }),
          ]);
          setThread(latest);
          setChat(result.session);
          setHistory(saved);
          setReload(null);
          scrollToEnd();
        } catch {
          setError("Your reply was saved. Reopen the conversation to continue.");
        }
      } catch (e) {
        setFailed(question);
        setDraft(question);
        setError(
          stop.signal.aborted
            ? "Response stopped. Check history if the reply had already finished."
            : tutorError(e),
        );
      } finally {
        controller.current = null;
        setPending("");
        setPartial("");
      }
    });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-sm font-medium" htmlFor="tutor-pdf">
          <FileText className="size-4 text-primary" />
          Study material
        </label>
        <select
          value={document}
          id="tutor-pdf"
          disabled={locked}
          className="h-10 w-full min-w-0 rounded-lg border bg-card px-3 text-sm sm:w-auto sm:max-w-md sm:flex-1"
          onChange={(e) => {
            const target = e.target.value;
            navigate(() => router.push(`/ai-tutor?document=${target}`));
          }}
        >
          {choices.map((item) => (
            <option key={item.id} value={item.id}>
              {item.title}
            </option>
          ))}
        </select>
        {docs.more && (
          <Button
            variant="outline"
            disabled={locked}
            onClick={() =>
              run(async () => {
                const next = await lookup<Documents>({ offset: String(docs.documents.length) });
                setDocs({ documents: [...docs.documents, ...next.documents], more: next.more });
              })
            }
          >
            More PDFs
          </Button>
        )}
        {pdf.page_count && (
          <span className="text-xs text-muted-foreground">
            {pdf.page_count} {pdf.page_count === 1 ? "page" : "pages"}
          </span>
        )}
      </div>
      <div className="grid h-[calc(100dvh-17rem)] min-h-[36rem] sm:min-h-[30rem] grid-rows-[auto_minmax(0,1fr)] overflow-hidden rounded-2xl border bg-card shadow-panel sm:h-[calc(100dvh-14rem)] lg:grid-cols-[14rem_minmax(0,1fr)] lg:grid-rows-1 xl:grid-cols-[16rem_minmax(0,1fr)]">
        <HistoryPanel
          sessions={history.sessions}
          selected={chat}
          more={history.more}
          disabled={locked}
          open={(id) => run(() => load(id))}
          loadMore={() =>
            run(async () => {
              const next = await lookup<Conversations>({
                document,
                offset: String(history.sessions.length),
              });
              setHistory({ sessions: [...history.sessions, ...next.sessions], more: next.more });
            })
          }
        />
        <div className="flex min-h-0 min-w-0 flex-col overflow-y-auto">
          <div
            ref={feed}
            role="log"
            aria-label="Tutoring conversation"
            aria-live="polite"
            tabIndex={0}
            className="min-h-32 flex-1 overflow-y-auto overscroll-contain px-4 py-5 sm:px-7"
          >
            <div className="mx-auto max-w-3xl space-y-6">
              {thread.more && (
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={locked}
                  onClick={() => run(() => load(chat, true))}
                >
                  Load earlier messages
                </Button>
              )}
              {!thread.messages.length && !pending && <Starters choose={choose} />}
              {thread.messages.map((m) =>
                m.role === "user" ? (
                  <Question key={m.id} text={m.content} />
                ) : (
                  <Reply key={m.id} document={document} answer={m} />
                ),
              )}
              {pending && (
                <>
                  <Question text={pending} />
                  {partial && (
                    <Reply document={document} answer={{ content: partial, sources: [] }} />
                  )}
                  <p className="flex items-center gap-2 text-sm text-accent-foreground">
                    <LoaderCircle className="size-4 motion-safe:animate-spin" />
                    {partial ? "Checking the reply…" : "Reading relevant passages…"}
                  </p>
                </>
              )}
              {locked && !pending && (
                <p role="status" className="text-sm text-muted-foreground">
                  Loading…
                </p>
              )}
            </div>
          </div>
          <div className="space-y-3 border-t bg-card p-3 sm:p-5">
            {error && (
              <div
                role="alert"
                className="flex flex-wrap items-center gap-2 text-sm text-destructive"
              >
                {error}
                {failed && (
                  <Button
                    size="sm"
                    variant="outline"
                    className="text-foreground"
                    disabled={locked || !adultDemo}
                    onClick={() => send(failed)}
                  >
                    Retry
                  </Button>
                )}
                {reload && (
                  <Button
                    size="sm"
                    variant="outline"
                    className="text-foreground"
                    disabled={locked}
                    onClick={() => run(() => load(reload))}
                  >
                    Reopen
                  </Button>
                )}
              </div>
            )}
            {!configured && (
              <p className="text-sm text-muted-foreground">
                Replies are temporarily unavailable. Saved chats are still available.
              </p>
            )}
            {configured && confirmation}
            <form
              className="flex items-end gap-2 rounded-xl border border-input p-2 shadow-control focus-within:border-primary"
              onSubmit={(e) => {
                e.preventDefault();
                void send(draft.trim());
              }}
            >
              <textarea
                ref={input}
                rows={2}
                maxLength={2000}
                disabled={locked || !configured || !!reload}
                value={draft}
                onChange={(e) => {
                  setDraft(e.target.value);
                  setFailed("");
                  setError("");
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    e.currentTarget.form?.requestSubmit();
                  }
                }}
                className="min-w-0 flex-1 resize-none px-2 py-1 text-base leading-6 focus-visible:outline-none sm:text-sm"
                aria-label="Ask a question about this PDF"
                placeholder={chat ? "Ask a follow-up…" : "Ask about this PDF…"}
              />
              {pending ? (
                <Button
                  type="button"
                  variant="secondary"
                  size="icon"
                  aria-label="Stop response"
                  onClick={() => controller.current?.abort()}
                >
                  <Square />
                </Button>
              ) : (
                <Button
                  type="submit"
                  size="icon"
                  disabled={locked || !configured || !adultDemo || !draft.trim() || !!reload}
                  aria-label="Send question"
                >
                  <ArrowUp />
                </Button>
              )}
            </form>
            <p className="text-center text-xs leading-5 text-muted-foreground">
              Gemini receives your question, recent context and selected PDF passages. Check
              important details against the source.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
