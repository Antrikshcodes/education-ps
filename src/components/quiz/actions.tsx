"use client";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { RotateCw } from "lucide-react";
import { Button } from "@/components/ui/button";

export async function postQuiz<T>(body: unknown): Promise<T> {
  const response = await fetch("/api/quizzes", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => null);
  if (!data || !response.ok)
    throw new Error(data?.error || "Couldn’t confirm the request. Check your quiz history.");
  return data;
}

export function useQuizAction() {
  const router = useRouter();
  const [navigating, transition] = useTransition();
  const lock = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function run(task: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      await task();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Please try again.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  async function startQuiz(body: unknown) {
    const { id } = await postQuiz<{ id: string }>(body);
    transition(() => router.push(`/quizzes/${id}`));
  }
  return { busy: busy || navigating, error, run, startQuiz };
}

export function Retake({ id }: { id: string }) {
  const { busy, error, run, startQuiz } = useQuizAction();
  return (
    <div>
      <Button disabled={busy} onClick={() => run(() => startQuiz({ action: "retake", id }))}>
        <RotateCw />
        {busy ? "Preparing…" : "Retake quiz"}
      </Button>
      {error && (
        <p className="mt-2 text-sm text-destructive" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
