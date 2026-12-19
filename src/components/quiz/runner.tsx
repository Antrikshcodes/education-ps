"use client";
import { activitySaved } from "@/lib/rewards/client";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Check, Save } from "lucide-react";
import type { Attempt } from "@/lib/quiz/schema";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { postQuiz, useQuizAction } from "./actions";
import { Explanation, Results } from "./results";

export function Runner({ initial }: { initial: Attempt }) {
  const router = useRouter();
  const [quiz, setQuiz] = useState(initial);
  const [answers, setAnswers] = useState(initial.answers);
  const [index, move] = useState(Math.max(0, initial.answers.indexOf(null)));
  const { run, busy, error } = useQuizAction();
  const confirm = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  if (quiz.evaluation) return <Results quiz={quiz} />;
  const q = quiz.questions[index],
    total = quiz.questions.length;
  const remaining = answers.filter((a) => a === null).length;
  const values = q.type === "boolean" ? [true, false] : [0, 1, 2, 3];
  const locked = !!quiz.feedback[index];
  const unchecked = quiz.settings.feedback && answers[index] !== null && !locked;
  function go(i: number) {
    move(i);
    requestAnimationFrame(() => heading.current?.focus());
  }
  function act(action: "save" | "submit" | "check") {
    confirm.current?.close();
    void run(async () => {
      const payload = action === "check" ? { index, answer: answers[index] } : { answers };
      const next = await postQuiz<Attempt>({
        id: quiz.id,
        revision: quiz.revision,
        action,
        ...payload,
      });
      setQuiz(next);
      setAnswers(next.answers);
      if (action === "save") router.push("/quizzes");
      if (action === "submit") {
        activitySaved();
        window.scrollTo({ top: 0 });
      }
    });
  }
  return (
    <Card className="gap-6 p-5 sm:p-8">
      <div className="space-y-3" aria-live="polite">
        <div className="flex flex-wrap justify-between gap-2 text-sm">
          <h2 ref={heading} tabIndex={-1} className="text-accent-foreground">
            Question {index + 1} of {total}
          </h2>
          <span className="text-muted-foreground">
            {total - remaining} answered · {remaining} remaining
          </span>
        </div>
        <progress
          className="block h-2 w-full overflow-hidden rounded-full accent-primary"
          aria-label="Questions answered"
          value={total - remaining}
          max={total}
        />
      </div>
      <fieldset
        disabled={locked || busy}
        key={q.id}
        className="min-w-0 space-y-3 [overflow-wrap:anywhere] motion-safe:animate-in motion-safe:fade-in"
      >
        <legend className="mb-4 w-full">
          <span className="mb-2 block text-xs font-medium text-muted-foreground">
            {q.type === "mcq" ? "Multiple choice" : "True or false"} · {q.difficulty}
          </span>
          <span className="block text-lg leading-7 font-semibold whitespace-pre-wrap sm:text-xl">
            {q.text}
          </span>
        </legend>
        {values.map((value, i) => {
          const chosen = answers[index] === value;
          return (
            <label
              key={i}
              className={cn(
                "flex items-center gap-3 rounded-xl border p-4 text-[15px] transition-colors focus-within:ring-2 focus-within:ring-ring",
                !locked && "cursor-pointer hover:border-primary/50",
                chosen && "border-primary bg-accent/70 font-medium",
              )}
            >
              <input
                name="answer"
                type="radio"
                checked={chosen}
                className="size-4 shrink-0 accent-primary"
                onChange={() => setAnswers((prev) => prev.map((a, n) => (n === index ? value : a)))}
              />
              {typeof value === "boolean" ? (value ? "True" : "False") : q.options[value]}
            </label>
          );
        })}
      </fieldset>
      {!locked && answers[index] !== null && (
        <div className="flex flex-wrap gap-2">
          {unchecked && (
            <Button disabled={busy} onClick={() => act("check")}>
              <Check />
              Check and lock answer
            </Button>
          )}
          <Button
            disabled={busy}
            variant="ghost"
            onClick={() => setAnswers((prev) => prev.map((a, n) => (n === index ? null : a)))}
          >
            Clear answer
          </Button>
        </div>
      )}
      {unchecked && (
        <p className="text-sm text-muted-foreground">
          Check this answer or clear it before moving on.
        </p>
      )}
      {locked && <Explanation quiz={quiz} index={index} />}
      <nav aria-label="Quiz questions" className="flex flex-wrap gap-1.5">
        {answers.map((value, i) => (
          <button
            key={i}
            disabled={busy || unchecked}
            aria-label={`Question ${i + 1}, ${value === null ? "unanswered" : "answered"}`}
            aria-current={index === i ? "step" : undefined}
            className={cn(
              "size-9 rounded-lg border text-sm transition-colors hover:border-primary",
              value !== null && "bg-accent text-accent-foreground",
              index === i && "border-primary bg-primary text-primary-foreground",
            )}
            onClick={() => go(i)}
          >
            {i + 1}
          </button>
        ))}
      </nav>
      <div className="flex flex-wrap justify-between gap-2 border-t pt-5">
        <Button
          variant="outline"
          disabled={!index || busy || unchecked}
          onClick={() => go(index - 1)}
        >
          <ArrowLeft />
          Previous
        </Button>
        {index < total - 1 && (
          <Button disabled={busy || unchecked} onClick={() => go(index + 1)}>
            Next
            <ArrowRight />
          </Button>
        )}
        <Button
          variant={index === total - 1 ? "default" : "outline"}
          disabled={busy || unchecked}
          onClick={() => confirm.current?.showModal()}
        >
          Submit quiz
        </Button>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button variant="ghost" disabled={busy || unchecked} onClick={() => act("save")}>
          <Save />
          Save and exit
        </Button>
        <p role="status" className="text-sm text-muted-foreground">
          {busy
            ? "Saving…"
            : quiz.settings.feedback
              ? "Checked answers are saved automatically."
              : "Save before leaving to keep your selections."}
        </p>
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <dialog
        ref={confirm}
        aria-labelledby="submit-title"
        className="fixed inset-0 m-auto w-[calc(100%-2rem)] max-w-sm rounded-xl border bg-card p-6 text-foreground shadow-xl backdrop:bg-black/30"
      >
        <h2 id="submit-title" className="text-xl">
          Submit this quiz?
        </h2>
        <p className="my-4 text-sm leading-6 text-muted-foreground">
          {remaining
            ? remaining + " unanswered. These questions will count against your score."
            : "All questions answered."}{" "}
          You won’t be able to change this attempt.
        </p>
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="outline" onClick={() => confirm.current?.close()}>
            Go back
          </Button>
          <Button disabled={busy} onClick={() => act("submit")}>
            Submit quiz
          </Button>
        </div>
      </dialog>
    </Card>
  );
}
