"use client";
import { requestJSON } from "@/lib/request";
import { useRef, useState, useTransition } from "react";

export async function submit<T>(body: unknown): Promise<T> {
  return requestJSON<T>("/api/flashcards", body, { timeout: 190000 });
}

export function useCardAction() {
  const lock = useRef(false);
  const [pending, transition] = useTransition();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  async function run(action: () => Promise<void>) {
    if (lock.current || pending) return;
    lock.current = true;
    setSaving(true);
    setError("");
    try {
      await action();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Please try again.");
    } finally {
      lock.current = false;
      setSaving(false);
    }
  }
  return { run, busy: pending || saving, error, transition, clearError: () => setError("") };
}
