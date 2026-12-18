"use client";

import { useRef, useState, useTransition } from "react";
import { RefreshCw, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";

export function RefreshLibrary() {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Button variant="outline" disabled={pending} onClick={() => start(() => router.refresh())}>
      <RefreshCw className={pending ? "animate-spin" : ""} /> Refresh
    </Button>
  );
}

export function DeleteDocument({
  id,
  title,
  detail = false,
}: {
  id: string;
  title: string;
  detail?: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const router = useRouter();

  async function remove() {
    setError("");
    setPending(true);
    try {
      const response = await fetch("/api/documents/" + id, {
        method: "DELETE",
        signal: AbortSignal.timeout(75000),
      });
      if (!response.ok) {
        setError((await response.json()).error || "Deletion failed. Please try again.");
        return;
      }
      dialog.current?.close();
      if (detail) router.replace("/library");
      router.refresh();
    } catch {
      setError("Couldn’t confirm deletion. Refresh your library to check.");
    } finally {
      setPending(false);
    }
  }
  return (
    <>
      <Button
        variant={detail ? "outline" : "ghost"}
        size={detail ? "default" : "icon"}
        aria-label={"Delete " + title}
        className="shrink-0 text-muted-foreground hover:text-destructive"
        onClick={() => {
          setError("");
          dialog.current?.showModal();
        }}
      >
        <Trash2 />
        {detail && "Delete"}
      </Button>
      <dialog
        ref={dialog}
        aria-labelledby={"delete-" + id}
        onCancel={(event) => {
          if (pending) event.preventDefault();
        }}
        className="fixed inset-0 m-auto w-[calc(100%-2rem)] max-w-sm rounded-xl border bg-card p-6 text-foreground shadow-xl backdrop:bg-black/30"
      >
        <h2 className="text-xl" id={"delete-" + id}>
          Delete this PDF?
        </h2>
        <p className="mt-3 text-sm leading-6 text-muted-foreground [overflow-wrap:anywhere]">
          “{title}”, its extracted text and linked study records will be permanently removed.
        </p>
        {error && (
          <p role="alert" className="mt-3 text-sm text-destructive">
            {error}
          </p>
        )}
        <div className="mt-6 flex justify-end gap-3">
          <Button variant="outline" disabled={pending} onClick={() => dialog.current?.close()}>
            Cancel
          </Button>
          <Button
            className="bg-destructive hover:bg-destructive/90"
            disabled={pending}
            onClick={remove}
          >
            {pending ? "Deleting…" : "Delete PDF"}
          </Button>
        </div>
      </dialog>
    </>
  );
}
