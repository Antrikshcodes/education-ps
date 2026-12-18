import type { Report } from "@/lib/analytics/report";
import type { Level } from "@/lib/analytics/mastery";
import { Card } from "@/components/ui/card";

const tone: Record<Level, string> = {
  "Needs revision": "bg-amber-50 text-amber-900",
  "Insufficient data": "bg-muted text-muted-foreground",
  "Not started": "bg-muted text-muted-foreground",
  Strong: "bg-accent text-accent-foreground",
  Mastered: "bg-emerald-50 text-emerald-900",
};

export function TopicPanel({ data }: { data: Report }) {
  return (
    <Card className="gap-4 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg">Topic mastery</h2>
        <div className="flex flex-wrap gap-2">
          {data.topics.counts.map(
            ({ level, count }) =>
              count > 0 && (
                <span
                  className={"rounded-md px-2 py-1 text-xs font-medium " + tone[level]}
                  key={level}
                >
                  {level} · {count}
                </span>
              ),
          )}
        </div>
      </div>
      {data.topics.items.length ? (
        <ul className="max-h-[30rem] divide-y overflow-y-auto">
          {data.topics.items.map((t, i) => (
            <li
              key={i}
              className="grid items-center gap-2 py-4 text-sm sm:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_auto]"
            >
              <div className="[overflow-wrap:anywhere]">
                <h3>{t.name}</h3>
                <span className="text-xs text-muted-foreground">{t.source}</span>
              </div>
              <div className="text-xs leading-5 text-muted-foreground">
                <p>
                  {[
                    t.questions && t.correct + "/" + t.questions + " quiz answers correct",
                    t.cards && t.recalled + "/" + t.cards + " cards recalled",
                    t.tasks && t.tasks + " tasks completed",
                    t.tracked && "Progress record",
                    t.started && t.planned && !t.tasks && "Study started",
                  ]
                    .filter(Boolean)
                    .join(" · ") || "Scheduled"}
                </p>
                {t.studied && <p>Last studied {t.studied}</p>}
                {t.recorded && <p>Progress record dated {t.recorded}</p>}
              </div>
              <span className={"w-fit rounded-md px-2 py-1 text-xs font-medium " + tone[t.level]}>
                {t.level}
                {t.observed >= 5 && " · " + t.score + "%"}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">
          No topic evidence in this period. Complete a quiz or review flashcards to see what needs
          practice.
        </p>
      )}
      <details className="space-y-2 text-xs leading-5 text-muted-foreground">
        <summary className="cursor-pointer font-medium text-accent-foreground">
          How mastery is calculated
        </summary>
        <p>
          Each quiz question and each distinct card reviewed count once in the selected period. A
          correct answer or a card’s latest Good or Easy rating counts as a success.
        </p>
        <p>
          With at least five responses, 85% or higher is Mastered, 70% to below 85% is Strong, and
          below 70% needs revision. Fewer responses give insufficient data. Planned tasks alone show
          as Not started. Task completion and saved progress provide context without raising your
          score.
        </p>
      </details>
    </Card>
  );
}
