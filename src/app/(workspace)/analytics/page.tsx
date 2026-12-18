import Link from "next/link";
import { notFound } from "next/navigation";
import { Lightbulb, ChartColumn } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { Overview, Study } from "@/components/analytics/study";
import { QuizPanel, DeckPanel } from "@/components/analytics/performance";
import { TopicPanel } from "@/components/analytics/topics";
import { periods, periodSchema } from "@/lib/analytics/schema";
import { personalReport } from "@/lib/analytics/report";

export const metadata = { title: "Learning analytics" };
export default async function AnalyticsPage({ searchParams }: PageProps<"/analytics">) {
  const selected = periodSchema.safeParse((await searchParams).range);
  if (!selected.success) notFound();
  const data = await personalReport(selected.data);
  const empty = data && !data.days.length && !data.decks.length && !data.topics.items.length;
  return (
    <>
      <PageHeader
        title="Learning analytics"
        description={
          data
            ? (data.period === "all" ? "All time" : data.activity.first + " – " + data.today) +
              " · " +
              data.zone
            : "Your learning activity and performance."
        }
        action={
          <form
            method="get"
            action="/analytics"
            aria-label="Analytics period"
            className="flex flex-wrap gap-1 rounded-xl border bg-card p-1 shadow-control"
          >
            {periods.map((range) => (
              <button
                key={range}
                type="submit"
                name="range"
                value={range}
                aria-pressed={range === selected.data}
                className="rounded-lg px-3 py-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted aria-pressed:bg-accent aria-pressed:text-accent-foreground sm:text-sm"
              >
                {range === "all" ? "All time" : range + " days"}
              </button>
            ))}
          </form>
        }
      />
      {!data ? (
        <Card className="p-5 text-sm" role="alert">
          Analytics are unavailable. Check the database migration and refresh.
        </Card>
      ) : empty ? (
        <Card className="items-center gap-4 px-6 py-14 text-center">
          <span className="rounded-xl bg-accent p-3 text-primary">
            <ChartColumn />
          </span>
          <h2 className="text-2xl">No activity in this period</h2>
          <p className="max-w-md text-sm leading-6 text-muted-foreground">
            Try a longer period, finish a timed study session, submit a quiz or review a card. Your
            results will appear here.
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            <Button asChild>
              <Link href="/planner">Open planner</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/quizzes">Practice a quiz</Link>
            </Button>
          </div>
        </Card>
      ) : (
        <div className="space-y-5">
          <Overview data={data} />
          {data.insights.length > 0 && (
            <section className="flex gap-3 rounded-xl border border-primary/15 bg-accent/50 p-5">
              <Lightbulb className="mt-0.5 size-5 shrink-0 text-accent-foreground" />
              <div className="min-w-0">
                <h2>Study insights</h2>
                <ul className="mt-2 list-disc space-y-1 pl-4 text-sm leading-6 [overflow-wrap:anywhere] marker:text-primary">
                  {data.insights.map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ul>
              </div>
            </section>
          )}
          <Study data={data} />
          <div className="grid gap-5 lg:grid-cols-2">
            <QuizPanel data={data} />
            <DeckPanel data={data} />
          </div>
          <TopicPanel data={data} />
        </div>
      )}
    </>
  );
}
