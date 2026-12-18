import Link from "next/link";
import { Card } from "@/components/ui/card";
import type { Summary } from "@/lib/quiz/schema";
import { Retake } from "./actions";

export function QuizHistory({
  items,
  compact = false,
}: {
  items: Summary[] | null;
  compact?: boolean;
}) {
  return (
    <Card className="gap-2 px-5 py-2">
      {!items ? (
        <p role="alert" className="py-5 text-sm">
          Couldn’t load quiz history. Refresh to try again.
        </p>
      ) : !items.length ? (
        <p className="py-6 text-sm text-muted-foreground">
          No quizzes yet. Generate a quiz from a PDF to start practicing.
        </p>
      ) : (
        <ul className="divide-y">
          {items.map((item) => (
            <li key={item.id} className="flex flex-wrap items-center gap-3 py-4">
              <div className="min-w-0 flex-[1_1_13rem] [overflow-wrap:anywhere]">
                <p className="text-sm font-semibold">{item.document_title}</p>
                <p className="mt-1 text-xs leading-5 text-muted-foreground">
                  {item.title} ·{" "}
                  {new Date(item.created_at).toLocaleDateString("en-GB", {
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                    timeZone: "UTC",
                  })}
                </p>
              </div>
              <span className="text-sm font-medium">
                {item.submitted_at
                  ? item.score + " / " + item.total_questions + " · " + item.percentage + "%"
                  : "In progress"}
              </span>
              <Link
                prefetch={false}
                href={`/quizzes/${item.id}`}
                className="rounded-lg bg-accent px-3 py-2 text-sm font-medium text-accent-foreground transition-colors hover:bg-primary hover:text-white"
              >
                {item.submitted_at ? "Results" : "Resume"}
              </Link>
              {!compact && item.submitted_at && <Retake id={item.id} />}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
