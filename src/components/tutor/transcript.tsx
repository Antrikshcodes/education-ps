import {
  ArrowUpRight,
  BookOpenText,
  GraduationCap,
  Lightbulb,
  ListOrdered,
  Sparkles,
} from "lucide-react";
import { Prose } from "@/components/ui/prose";
import type { Answer } from "@/lib/tutor/types";

const starters = [
  [BookOpenText, "Key concepts", "Explain the most important concepts in this document."],
  [
    Lightbulb,
    "Start simple",
    "Teach me the main idea like I’m a beginner. Give an example from the PDF.",
  ],
  [ListOrdered, "Step by step", "Explain the opening topic step by step."],
  [
    GraduationCap,
    "Exam preparation",
    "Which topics should I revise for a written exam based on this material?",
  ],
] as const;

export function Starters({ choose }: { choose: (question: string) => void }) {
  return (
    <div className="mx-auto max-w-xl py-5 text-center">
      <div className="mx-auto mb-4 grid size-11 place-items-center rounded-xl bg-accent text-primary">
        <Sparkles className="size-5" />
      </div>
      <h2 className="text-xl">What would you like to understand?</h2>
      <p className="mt-2 text-sm text-muted-foreground">
        Ask about a passage or start with a suggestion.
      </p>
      <div className="mt-5 grid gap-2 sm:grid-cols-2">
        {starters.map(([Icon, title, question]) => (
          <button
            key={title}
            type="button"
            onClick={() => choose(question)}
            className="flex items-center gap-2.5 rounded-xl border px-4 py-3 text-left text-sm font-medium transition-colors hover:border-primary/40 hover:bg-accent/50"
          >
            <Icon className="size-4 text-primary" />
            {title}
          </button>
        ))}
      </div>
    </div>
  );
}

export function Question({ text }: { text: string }) {
  return (
    <div className="ml-auto w-fit max-w-[90%] rounded-2xl rounded-br-sm bg-accent px-4 py-3 text-[15px] leading-6 whitespace-pre-wrap [overflow-wrap:anywhere]">
      <span className="sr-only">You asked </span>
      {text}
    </div>
  );
}

export function Reply({ document, answer }: { document: string; answer: Answer }) {
  return (
    <article className="space-y-3 text-[15px] [overflow-wrap:anywhere]">
      <h3 className="flex items-center gap-2 text-sm text-accent-foreground">
        <Sparkles className="size-4" />
        Learnova Tutor
      </h3>
      <Prose text={answer.content} />
      {answer.sources.length > 0 && (
        <div className="space-y-2">
          {answer.sources.map((source, i) => (
            <details key={i} className="rounded-lg border bg-muted/60 px-3 py-2 text-sm">
              <summary className="flex items-center justify-between gap-2 text-xs font-medium text-accent-foreground">
                {source.page ? "Source · Page " + source.page : "Source · PDF excerpt"}
                <span className="text-muted-foreground">View excerpt</span>
              </summary>
              <blockquote className="mt-2 leading-6 text-muted-foreground">
                “{source.quote}”
              </blockquote>
              {source.page && (
                <a
                  className="mt-2 inline-flex items-center gap-1 text-xs text-accent-foreground hover:underline"
                  target="_blank"
                  rel="noopener noreferrer"
                  href={`/library/${document}?page=${source.page}`}
                >
                  Open page {source.page}
                  <ArrowUpRight className="size-3" />
                </a>
              )}
            </details>
          ))}
        </div>
      )}
    </article>
  );
}
