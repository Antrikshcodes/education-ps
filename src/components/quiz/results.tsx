import { ArrowUpRight, CheckCircle2, CircleMinus, XCircle } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Prose } from "@/components/ui/prose";
import type { Attempt, PublicQuestion } from "@/lib/quiz/schema";
import { Retake } from "./actions";

function label(q: PublicQuestion, value: number | boolean | null) {
  if (value === null) return "Unanswered";
  if (typeof value === "boolean") return value ? "True" : "False";
  return q.options[value];
}

export function Explanation({ quiz, index }: { quiz: Attempt; index: number }) {
  const info = quiz.feedback[index];
  if (!info) return null;
  const q = quiz.questions[index],
    answer = quiz.answers[index];
  const correct = answer === info.correct;
  const Icon = correct ? CheckCircle2 : answer === null ? CircleMinus : XCircle;
  return (
    <div className="space-y-3 text-sm leading-6 [overflow-wrap:anywhere]">
      <p
        className={
          "flex items-center gap-2 font-semibold " +
          (correct
            ? "text-emerald-700"
            : answer === null
              ? "text-muted-foreground"
              : "text-destructive")
        }
      >
        <Icon className="size-4" />
        {correct ? "Correct" : answer === null ? "Unanswered" : "Incorrect"}
      </p>
      <div className="rounded-lg bg-muted px-4 py-3">
        <p>
          <span className="text-muted-foreground">Your answer · </span>
          {label(q, answer)}
        </p>
        {!correct && <p className="font-medium">Correct answer · {label(q, info.correct)}</p>}
      </div>
      <Prose text={info.explanation} />
      <blockquote className="border-l-2 border-primary/40 pl-3 text-muted-foreground">
        “{info.quote}”
      </blockquote>
      {info.page && (
        <a
          href={`/library/${quiz.document_id}?page=${info.page}`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-accent-foreground hover:underline"
        >
          Source · Page {info.page}
          <ArrowUpRight className="size-4" />
        </a>
      )}
    </div>
  );
}

export function Results({ quiz }: { quiz: Attempt }) {
  const stats = quiz.evaluation;
  if (!stats) return null;
  const areas = stats.topics
    .filter((t) => t.score < t.total)
    .sort((a, b) => a.score / a.total - b.score / b.total);
  return (
    <div className="space-y-6 [overflow-wrap:anywhere]">
      <Card className="p-5 sm:p-8">
        <div className="grid gap-6 sm:grid-cols-2">
          <div>
            <h2 className="text-sm font-medium text-muted-foreground">Quiz results</h2>
            <p className="mt-3 text-4xl font-semibold tracking-tight">
              {stats.score} / {quiz.total_questions}{" "}
              <span className="text-primary">· {stats.percentage}%</span>
            </p>
            <p className="mt-3 text-sm leading-6">
              {areas.length
                ? "Start your revision with " + areas[0].name + "."
                : "You answered every question correctly."}
            </p>
          </div>
          <dl className="grid grid-cols-3 gap-2 self-center rounded-xl bg-muted px-2 py-4 text-center">
            {(
              [
                ["Correct", stats.score],
                ["Incorrect", stats.incorrect],
                ["Skipped", stats.unanswered],
              ] as const
            ).map(([name, count]) => (
              <div key={name} className="flex flex-col-reverse gap-1">
                <dt className="text-xs text-muted-foreground">{name}</dt>
                <dd className="text-xl font-semibold">{count}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="space-y-3 border-t pt-5">
          <h3>Performance by topic</h3>
          {stats.topics.map((t) => (
            <div key={t.name}>
              <div className="mb-1.5 flex justify-between gap-3 text-sm">
                <span>{t.name}</span>
                <span className="shrink-0 text-muted-foreground">
                  {t.score} / {t.total}
                </span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-accent">
                <div
                  className="h-full rounded-full bg-primary"
                  style={{ width: (100 * t.score) / t.total + "%" }}
                />
              </div>
            </div>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          <Retake id={quiz.id} />
          <Button asChild variant="outline">
            <a href="#review">Review answers</a>
          </Button>
          <Button asChild variant="outline">
            <Link href={`/library/${quiz.document_id}`}>Return to document</Link>
          </Button>
          <Button asChild variant="link">
            <Link href={`/quizzes?document=${quiz.document_id}`}>Generate another quiz</Link>
          </Button>
        </div>
      </Card>
      <section id="review" className="scroll-mt-6 space-y-4">
        <h2 className="text-xl">Answer review</h2>
        <p className="text-sm text-muted-foreground">
          Check the AI-generated answer key against the cited passages.
        </p>
        {quiz.questions.map((q, index) => (
          <Card key={q.id} className="gap-3 px-5 sm:px-7">
            <p className="text-xs font-medium text-accent-foreground">
              Question {index + 1} · {q.topic}
            </p>
            <h3 className="whitespace-pre-wrap">{q.text}</h3>
            <Explanation quiz={quiz} index={index} />
          </Card>
        ))}
      </section>
    </div>
  );
}
