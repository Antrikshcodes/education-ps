import Link from "next/link";
import type { Report } from "@/lib/analytics/report";
import { Card } from "@/components/ui/card";
import { Timeline } from "./timeline";
import { percent } from "./format";

export function QuizPanel({ data }: { data: Report }) {
  const q = data.quizzes;
  return (
    <Card className="min-w-0 gap-4 p-5">
      <h2 className="text-lg">Quiz performance</h2>
      {q.count ? (
        <>
          <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
            <span>
              Average <strong>{percent(q.average)}</strong>
            </span>
            <span>
              Highest <strong>{percent(q.high)}</strong>
            </span>
            <span>
              Lowest <strong>{percent(q.low)}</strong>
            </span>
          </div>
          <Timeline
            key={data.period}
            quiz
            days={data.days}
            first={data.activity.first}
            span={data.activity.span}
          />
          {(
            [
              ["Subject", q.subjects],
              ["Document", q.documents],
            ] as const
          ).map(
            ([label, list]) =>
              list.length > 0 && (
                <div key={label} className="max-h-64 overflow-y-auto">
                  <table className="w-full table-fixed text-left text-xs">
                    <caption className="sr-only">Scores by {label}</caption>
                    <thead className="sticky top-0 bg-card text-muted-foreground">
                      <tr>
                        <th className="w-2/5 py-2">{label}</th>
                        <th>Quizzes</th>
                        <th>Avg.</th>
                        <th>Change</th>
                      </tr>
                    </thead>
                    <tbody>
                      {list.map((item) => (
                        <tr className="border-t" key={item.id}>
                          <td className="py-3 pr-2 font-medium [overflow-wrap:anywhere]">
                            {label === "Document" ? (
                              <Link
                                className="hover:underline"
                                prefetch={false}
                                href={`/library/${item.id}`}
                              >
                                {item.name}
                              </Link>
                            ) : (
                              item.name
                            )}
                          </td>
                          <td>{item.count}</td>
                          <td>{percent(item.average)}</td>
                          <td>
                            {item.change === null
                              ? "—"
                              : (item.change > 0 ? "+" : "") + item.change + " pts"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ),
          )}
          <p className="text-xs leading-5 text-muted-foreground">
            Change compares the first and last quiz days in the selected period, in percentage
            points. A dash means fewer than two quiz days.
          </p>
        </>
      ) : (
        <p className="text-sm text-muted-foreground">
          No submitted quizzes in this period.{" "}
          <Link className="text-accent-foreground hover:underline" href="/quizzes">
            Open quizzes
          </Link>
        </p>
      )}
    </Card>
  );
}
export function DeckPanel({ data }: { data: Report }) {
  const c = data.cards;
  return (
    <Card className="min-w-0 gap-4 p-5">
      <h2 className="text-lg">Flashcard review</h2>
      {!c.total ? (
        <p className="text-sm text-muted-foreground">
          Save a deck to track recall and upcoming reviews.{" "}
          <Link className="text-accent-foreground" href="/flashcards">
            Open flashcards
          </Link>
        </p>
      ) : (
        <>
          <p className="text-sm">
            {c.reviewed} distinct cards · {data.activity.range.reviews} reviews in this period
          </p>
          <div className="rounded-xl bg-accent p-4">
            <h3 className="text-lg text-accent-foreground">{c.due} due now</h3>
            <p className="mt-1 text-sm">
              {c.later} later today · {c.upcoming} in the following 7 days
            </p>
            <Link
              prefetch={false}
              className="mt-3 inline-block text-sm font-medium text-accent-foreground hover:underline"
              href={c.due ? "/flashcards/due" : "/flashcards"}
            >
              {c.due ? "Review due cards" : "Browse decks"} →
            </Link>
          </div>
          <h3 className="text-sm">
            Current decks · {c.mastered} of {c.total} cards mastered
          </h3>
          <ul className="max-h-72 divide-y overflow-y-auto">
            {data.decks.map((deck) => (
              <li className="space-y-2 py-3" key={deck.id}>
                <Link
                  prefetch={false}
                  className="text-sm font-medium [overflow-wrap:anywhere] hover:text-primary"
                  href={`/flashcards/${deck.id}`}
                >
                  {deck.title}
                </Link>
                <div className="h-1.5 rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-primary"
                    style={{ width: (100 * deck.mastered) / deck.total + "%" }}
                  />
                </div>
                <p className="text-xs text-muted-foreground">
                  {deck.mastered}/{deck.total} mastered · {deck.due} due now · {deck.reviewed}{" "}
                  reviewed in period
                </p>
              </li>
            ))}
          </ul>
          <p className="text-xs text-muted-foreground">
            Mastery and deadlines show the current schedule. Choose Reviews in Study activity to see
            the history.
          </p>
        </>
      )}
    </Card>
  );
}
