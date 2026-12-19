"use client";
import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { Day } from "@/lib/analytics/schema";
import { plus } from "@/lib/planner/time";
import { Button } from "@/components/ui/button";
import { duration, dateLabel } from "./format";

const labels = { ms: "Study time", sessions: "Sessions", reviews: "Reviews", score: "Quiz score" };
type Metric = keyof typeof labels;
type Props = { days: Day[]; first: string; span: number; quiz?: boolean };
const value = (m: Metric, n: number) =>
  m === "ms" ? duration(n) : m === "score" ? n + "%" : String(n);

function series({ days, first, span }: Props, metric: Metric) {
  const width = Math.ceil(span / 30);
  const bins = Array.from({ length: Math.ceil(span / width) }, (_, i) => ({
    from: plus(first, i * width),
    to: plus(first, Math.min(span, (i + 1) * width) - 1),
    total: 0,
    attempts: 0,
  }));
  for (const d of days) {
    const i = Math.floor((Date.parse(d.day) - Date.parse(first)) / (86400000 * width));
    const bin = bins[i];
    bin.total += metric === "score" ? d.points : d[metric];
    bin.attempts += d.quizzes;
  }
  return {
    width,
    points: bins.map((b) => ({
      ...b,
      amount: metric !== "score" ? b.total : b.attempts ? Math.round(b.total / b.attempts) : null,
    })),
  };
}

export function Timeline(props: Props) {
  const [metric, select] = useState<Metric>(props.quiz ? "score" : "ms");
  const [hover, highlight] = useState<number | null>(null);
  const [start, page] = useState(0);
  const { days, first, span, quiz } = props;
  const { points, width } = useMemo(
    () => series({ days, first, span }, metric),
    [days, first, span, metric],
  );
  // Keep the midpoint label integral even for just one session or review.
  const unit = metric === "ms" ? 120000 : 2;
  const peak = Math.max(1, ...points.map((p) => p.amount ?? 0));
  const max = props.quiz ? 100 : Math.ceil(peak / unit) * unit;
  const latest = points.findLastIndex((p) => p.amount !== null && (props.quiz || p.amount > 0));
  const index = Math.min(hover ?? Math.max(0, latest), points.length - 1);
  const item = points[index] ?? points[0];
  const summary = (p: typeof item) =>
    p.from +
    (p.from === p.to ? "" : " – " + p.to) +
    " · " +
    (p.amount === null ? "No quizzes" : value(metric, p.amount)) +
    (props.quiz && p.attempts
      ? " across " + p.attempts + (p.attempts === 1 ? " attempt" : " attempts")
      : "");
  const line = points.flatMap((p, i) =>
    p.amount === null ? [] : [[((i + 0.5) * 100) / points.length, 100 - p.amount]],
  );
  const rows = useMemo(() => days.filter((d) => !quiz || d.quizzes).reverse(), [days, quiz]);
  const offset = start < rows.length ? start : 0;
  return (
    <div className="min-w-0 space-y-4">
      {!props.quiz && (
        <div className="flex flex-wrap gap-1">
          {(["ms", "sessions", "reviews"] as const).map((m) => (
            <button
              key={m}
              aria-pressed={m === metric}
              onClick={() => {
                select(m);
                highlight(null);
              }}
              className="rounded-lg px-3 py-2 text-xs font-medium text-muted-foreground hover:bg-muted aria-pressed:bg-accent aria-pressed:text-accent-foreground"
            >
              {labels[m]}
            </button>
          ))}
        </div>
      )}
      <p className="text-xs text-muted-foreground">
        {width === 1 ? "Daily" : width + "-day groups · last group may be shorter"} ·{" "}
        {props.quiz ? "Average score (0–100%)" : labels[metric]}
      </p>
      {latest < 0 ? (
        <p className="grid min-h-32 place-items-center rounded-xl bg-muted px-4 text-center text-sm text-muted-foreground">
          No {labels[metric].toLowerCase()} recorded in this period.
        </p>
      ) : (
        <>
          <figure aria-label={labels[metric] + " by date"} className="space-y-2">
            <figcaption className="flex min-h-11 items-center justify-between gap-2 text-sm font-medium tabular-nums">
              <span aria-live="polite">{summary(item)}</span>
              <span className="flex gap-1">
                <Button
                  size="icon"
                  variant="outline"
                  aria-label="Previous interval"
                  disabled={index === 0}
                  onClick={() => highlight(index - 1)}
                >
                  <ChevronLeft />
                </Button>
                <Button
                  size="icon"
                  variant="outline"
                  aria-label="Next interval"
                  disabled={index === points.length - 1}
                  onClick={() => highlight(index + 1)}
                >
                  <ChevronRight />
                </Button>
              </span>
            </figcaption>
            <div className="flex items-stretch gap-2">
              <div
                aria-hidden
                className="flex flex-col justify-between py-1 text-right text-[11px] text-muted-foreground"
              >
                <span>{value(metric, max)}</span>
                <span>{value(metric, Math.floor(max / 2))}</span>
                <span>0</span>
              </div>
              <div
                className="relative my-2 flex h-36 min-w-0 flex-1 border-y"
                onMouseLeave={() => highlight(null)}
              >
                <div className="absolute inset-x-0 top-1/2 border-t border-dashed" />
                {props.quiz && (
                  <svg
                    aria-hidden
                    className="pointer-events-none absolute inset-0 size-full overflow-visible"
                    viewBox="0 0 100 100"
                    preserveAspectRatio="none"
                  >
                    <polyline
                      points={line.map((p) => p.join(",")).join(" ")}
                      fill="none"
                      stroke="var(--primary)"
                      strokeWidth="2"
                      vectorEffect="non-scaling-stroke"
                    />
                  </svg>
                )}
                {points.map((p, i) => (
                  <button
                    key={p.from}
                    aria-label={summary(p)}
                    onClick={() => highlight(i)}
                    onFocus={() => highlight(i)}
                    onMouseEnter={() => highlight(i)}
                    className="relative flex h-full min-w-0 flex-1 items-end justify-center rounded-sm hover:bg-primary/5"
                  >
                    {p.amount !== null &&
                      (props.quiz ? (
                        <span
                          className={
                            "absolute size-2.5 translate-y-1/2 rounded-full border-2 border-primary " +
                            (i === index ? "bg-primary" : "bg-card")
                          }
                          style={{ bottom: p.amount + "%" }}
                        />
                      ) : (
                        <span
                          className={
                            "w-[72%] max-w-10 rounded-t-sm transition-colors " +
                            (i === index ? "bg-primary" : "bg-violet-300")
                          }
                          style={{ height: (100 * p.amount) / max + "%" }}
                        />
                      ))}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex justify-between text-xs text-muted-foreground">
              <span>{dateLabel(props.first)}</span>
              <span>{dateLabel(points[points.length - 1].to)}</span>
            </div>
          </figure>
          <details className="text-xs">
            <summary className="cursor-pointer font-medium text-accent-foreground">
              Daily values
            </summary>
            <div
              className="mt-3 overflow-x-auto"
              role="region"
              tabIndex={0}
              aria-label="Daily values"
            >
              <table className="w-full min-w-80 text-left tabular-nums">
                <caption className="sr-only">Recorded days in reverse order</caption>
                <thead>
                  <tr className="text-muted-foreground">
                    <th>Date</th>
                    {props.quiz ? (
                      <>
                        <th>Quizzes</th>
                        <th>Average</th>
                      </>
                    ) : (
                      <>
                        <th>Time</th>
                        <th>Sessions</th>
                        <th>Reviews</th>
                      </>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {rows.slice(offset, offset + 10).map((d) => (
                    <tr key={d.day} className="border-t">
                      <td className="py-2">{d.day}</td>
                      {props.quiz ? (
                        <>
                          <td>{d.quizzes}</td>
                          <td>{Math.round(d.points / d.quizzes)}%</td>
                        </>
                      ) : (
                        <>
                          <td>{duration(d.ms)}</td>
                          <td>{d.sessions}</td>
                          <td>{d.reviews}</td>
                        </>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {rows.length > 10 && (
              <div className="mt-2 flex justify-between">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={!offset}
                  onClick={() => page(offset - 10)}
                >
                  <ChevronLeft />
                  Newer
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={offset + 10 >= rows.length}
                  onClick={() => page(offset + 10)}
                >
                  Older
                  <ChevronRight />
                </Button>
              </div>
            )}
          </details>
        </>
      )}
    </div>
  );
}
