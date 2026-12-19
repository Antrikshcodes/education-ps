"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { CheckCircle2, CloudUpload, LoaderCircle, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { hasPdfHeader, validatePdf, type LibraryDocument } from "@/lib/documents/pdf";
import { cn } from "@/lib/utils";

type UploadState =
  | { step: "idle" }
  | { step: "sending"; percent: number }
  | { step: "processing" }
  | { step: "done" | "error"; message: string; id?: string };

function send(file: File, progress: (state: UploadState) => void) {
  return new Promise<LibraryDocument>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/documents");
    xhr.responseType = "json";
    xhr.timeout = 190000;
    xhr.setRequestHeader("Content-Type", file.type);
    xhr.setRequestHeader("X-PDF-Name", encodeURIComponent(file.name));
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable)
        progress({ step: "sending", percent: Math.round((100 * event.loaded) / event.total) });
    };
    xhr.upload.onload = () => progress({ step: "processing" });
    xhr.onload = () => {
      if (xhr.status === 413)
        return reject(
          new Error(
            "This server cannot accept a PDF this large. Try splitting it into smaller files.",
          ),
        );
      if (xhr.status === 401)
        return reject(new Error("Your session expired. Sign in again to upload."));
      if (xhr.status === 201 && xhr.response?.document?.id) resolve(xhr.response.document);
      else
        reject(
          new Error(xhr.response?.error || "Upload failed. Check your library and try again."),
        );
    };
    const interrupted = () =>
      reject(new Error("Connection interrupted. Refresh your library before trying again."));
    xhr.onerror = interrupted;
    xhr.ontimeout = interrupted;
    xhr.onabort = interrupted;
    xhr.send(file);
  });
}

export function UploadZone() {
  const input = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const [dragging, setDragging] = useState(false);
  const [state, setState] = useState<UploadState>({ step: "idle" });
  const busy = state.step === "sending" || state.step === "processing";

  async function select(files: File[]) {
    if (busy || !files.length) return;
    const file = files[0];
    const issue =
      files.length !== 1
        ? "Upload one PDF at a time."
        : validatePdf(file.name, file.type, file.size);
    if (issue) return setState({ step: "error", message: issue });
    setState({ step: "sending", percent: 0 });
    try {
      const header = new Uint8Array(await file.slice(0, 12).arrayBuffer());
      if (!hasPdfHeader(header))
        return setState({ step: "error", message: "This file has no valid PDF signature." });
      const result = await send(file, setState);
      setState({
        step: result.status === "ready" ? "done" : "error",
        id: result.id,
        message: result.processing_error ?? "Your PDF is ready to read.",
      });
    } catch (error) {
      setState({
        step: "error",
        message:
          error instanceof Error && error.name === "Error"
            ? error.message
            : "Couldn’t read the file.",
      });
    } finally {
      router.refresh();
    }
  }

  return (
    <section
      id="upload"
      aria-label="Upload a PDF"
      aria-busy={busy}
      className={cn(
        "scroll-mt-6 rounded-xl border border-dashed bg-white p-5 transition-colors sm:p-7",
        dragging ? "border-primary bg-accent" : "border-violet-300",
      )}
      onDragOver={(event) => {
        event.preventDefault();
        if (!busy) setDragging(true);
      }}
      onDragLeave={(event) => {
        if (!(
          event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget)
        ))
          setDragging(false);
      }}
      onDrop={(event) => {
        event.preventDefault();
        setDragging(false);
        void select(Array.from(event.dataTransfer.files));
      }}
    >
      <div className="flex flex-col items-center gap-4 text-center sm:flex-row sm:text-left">
        <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-accent text-primary">
          {busy ? <LoaderCircle className="animate-spin" /> : <CloudUpload />}
        </span>
        <div className="flex-1">
          <h2 className="text-lg">
            {dragging ? "Drop your PDF here" : "Add a PDF to your library"}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Drag and drop or browse your files. Up to 20 MB, with selectable text.
          </p>
        </div>
        <input
          ref={input}
          hidden
          type="file"
          accept=".pdf,application/pdf"
          disabled={busy}
          onChange={(event) => {
            void select(Array.from(event.target.files ?? []));
            event.target.value = "";
          }}
        />
        <Button type="button" disabled={busy} onClick={() => input.current?.click()}>
          Browse files
        </Button>
      </div>
      <div role="status" aria-live="polite">
        {state.step === "sending" && (
          <div className="mt-5 text-sm">
            Uploading · {state.percent}%
            <progress
              className="mt-2 block h-2 w-full accent-primary"
              value={state.percent}
              max={100}
              aria-label="Upload progress"
            />
          </div>
        )}
        {state.step === "processing" && (
          <p className="mt-5 text-sm text-accent-foreground">
            Saving privately and extracting page text…
          </p>
        )}
        {(state.step === "done" || state.step === "error") && (
          <div
            className={cn(
              "mt-5 flex flex-wrap items-center gap-2 border-t pt-4 text-sm",
              state.step === "done" ? "text-accent-foreground" : "text-destructive",
            )}
          >
            {state.step === "done" ? (
              <CheckCircle2 className="size-4" />
            ) : (
              <TriangleAlert className="size-4" />
            )}
            {state.message}
            {state.id && (
              <Link
                className="font-medium underline underline-offset-4"
                href={`/library/${state.id}`}
              >
                Open details
              </Link>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
