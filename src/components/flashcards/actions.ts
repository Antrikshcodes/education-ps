"use client";
import { useRef, useState, useTransition } from "react";

export async function submit<T>(body: unknown): Promise<T> {
  const response = await fetch("/api/flashcards", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data)
    throw new Error(data?.error || "Couldn’t confirm your request. Refresh to check your library.");
  return data;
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
