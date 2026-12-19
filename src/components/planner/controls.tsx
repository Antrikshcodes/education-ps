"use client";
import { activitySaved } from "@/lib/rewards/client";
import { useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Command, Snapshot } from "@/lib/planner/schema";

type WithoutRevision<T> = T extends Command ? Omit<T, "revision"> : never;
export type Action = WithoutRevision<Command>;
export type Submit = (action: Action) => void;
export const field =
  "mt-1.5 h-11 w-full min-w-0 rounded-lg border border-input bg-background px-3 text-sm font-normal shadow-control";
export const label = "block min-w-0 text-sm font-medium";
export const nice = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).replaceAll("_", " ");
export const dateLabel = (date: string) =>
  new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(date + "T12:00Z"));
export function Modal({
  title,
  progress,
  children,
  close,
  busy,
  error,
}: {
  title: string;
  progress: string;
  children: React.ReactNode;
  close: () => void;
  busy: boolean;
  error: string;
}) {
  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open && !busy) close();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-secondary/35 data-[state=open]:animate-in data-[state=open]:fade-in" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed top-1/2 left-1/2 z-50 max-h-[92dvh] w-[min(94vw,40rem)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl border bg-card shadow-xl"
        >
          <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b bg-card px-5 py-3">
            <Dialog.Title className="text-xl [overflow-wrap:anywhere]">{title}</Dialog.Title>
            <Dialog.Close asChild>
              <Button size="icon" variant="ghost" aria-label="Close" disabled={busy}>
                <X />
              </Button>
            </Dialog.Close>
          </div>
          <fieldset disabled={busy} className="min-w-0 space-y-4 p-5">
            {children}
          </fieldset>
          {(error || busy) && (
            <p
              role={error ? "alert" : "status"}
              className={
                "sticky bottom-0 border-t bg-card p-4 text-sm " +
                (error ? "text-destructive" : "text-primary")
              }
            >
              {error || progress || "Saving…"}
            </p>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export function usePlanner(initial: Snapshot) {
  const [data, setData] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const lock = useRef(false);
  async function run<T>(action: Action, success: (value: T) => void) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/planner", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...action, revision: data.revision }),
      });
      const value = await response.json();
      if (!response.ok) throw new Error(value?.error || "Refresh and try again.");
      success(value);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Refresh to confirm the result.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  function save(action: Action, after?: (value: Snapshot) => void) {
    void run<Snapshot>(action, (result) => {
      setData(result);
      activitySaved();
      after?.(result);
    });
  }
  return { data, save, run, error, busy, clear: () => setError("") };
}
