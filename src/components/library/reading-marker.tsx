"use client";
import { useState } from "react";
import { BookMarked, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { requestJSON } from "@/lib/request";

export function ReadingMarker({ id, page, pages }: { id: string; page: number; pages: number }) {
  const [saving, setSaving] = useState(false);
  const [progress, setProgress] = useState<number>();
  const [error, setError] = useState("");
  async function mark() {
    setSaving(true);
    setError("");
    try {
      const result = await requestJSON<{ progress: number }>(
        "/api/documents/" + id,
        { page },
        { method: "PATCH" },
      );
      setProgress(result.progress);
    } catch {
      setError("Couldn’t save your place. Check your connection and try again.");
    } finally {
      setSaving(false);
    }
  }
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button
        size="sm"
        variant="outline"
        disabled={saving || progress !== undefined}
        onClick={mark}
      >
        {progress !== undefined ? <Check /> : <BookMarked />}
        {saving
          ? "Saving…"
          : progress !== undefined
            ? "Saved"
            : page === pages
              ? "Mark as finished"
              : "Mark read through page " + page}
      </Button>
      <span role="status" className="text-xs text-muted-foreground">
        {progress === undefined
          ? ""
          : progress === 100
            ? "Reading complete"
            : "Resume on page " + (page + 1) + " from your dashboard."}
      </span>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
