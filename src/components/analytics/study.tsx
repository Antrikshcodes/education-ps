import { Clock3, BookOpenCheck, Layers, Target } from "lucide-react";
import { Card } from "@/components/ui/card";
import { WeeklyActivity } from "@/components/dashboard/weekly-activity";
import type { Report } from "@/lib/analytics/report";
import { Timeline } from "./timeline";
import { duration, percent } from "./format";

export function Overview({ data }: { data: Report }) {
  const { range } = data.activity;
  const items = [
    [Clock3, "Study time", duration(range.ms), range.sessions + " completed sessions"],
    [
      BookOpenCheck,
      "Average quiz score",
      percent(data.quizzes.average),
      data.quizzes.count + " quizzes completed",
    ],
    [Layers, "Cards reviewed", data.cards.reviewed, range.reviews + " review events"],
    [Target, "Topics mastered", data.topics.mastered, data.topics.weak + " need revision"],
  ] as const;
  return (
    <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
      {items.map(([Icon, label, value, hint]) => (
        <Card key={label} className="gap-2 p-4 sm:p-5">
          <div className="flex flex-wrap items-center gap-2 text-sm font-medium">
            <Icon className="size-4 text-primary" />
            {label}
          </div>
          <p className="mt-1 text-2xl font-semibold tracking-tight tabular-nums sm:text-3xl">
            {value}
          </p>
          <p className="text-xs text-muted-foreground">{hint}</p>
        </Card>
      ))}
    </div>
  );
}
export function Goals({ data }: { data: Report }) {
  const { range, week, today, consistency, span } = data.activity;
  return (
    <Card className="min-w-0 gap-4 p-5">
      <h2 className="text-lg">Study goals</h2>
      {(
        [
          ["Today", today],
          ["This week so far", week],
          ["Selected period", range],
        ] as const
      ).map(([name, goal]) => (
        <div key={name} className="space-y-1.5">
          <div className="flex flex-wrap justify-between gap-1 text-sm font-medium">
            <span>{name}</span>
            <span>{goal.goal === null ? "No goal" : percent(goal.goal)}</span>
          </div>
          {goal.goal !== null && (
            <div className="h-1.5 rounded-full bg-muted">
              <div className="h-full rounded-full bg-primary" style={{ width: goal.goal + "%" }} />
            </div>
          )}
          <p className="text-xs text-muted-foreground">
            {goal.completedMinutes} of {goal.planned} planned minutes complete · {duration(goal.ms)}{" "}
            timed
          </p>
        </div>
      ))}
      <div className="space-y-2 border-t pt-4 text-sm">
        <p>
          {range.completed} tasks complete · {range.pending} pending
        </p>
        <p>
          <strong>{percent(consistency)}</strong> consistency · {range.active} of {span} days active
        </p>
        <p className="text-xs leading-5 text-muted-foreground">
          A timed study session, quiz submission, card review or finished task makes a day active.
          Goal progress uses the estimated minutes of completed tasks.
        </p>
      </div>
    </Card>
  );
}
export function Study({ data }: { data: Report }) {
  const { first, span, weekdays } = data.activity;
  return (
    <section className="grid min-w-0 gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(18rem,1fr)]">
      <div className="grid min-w-0 gap-5">
        <Card className="min-w-0 gap-3 p-5">
          <h2 className="text-lg">Study activity</h2>
          <Timeline key={data.period} days={data.days} first={first} span={span} />
        </Card>
        {data.activity.range.ms > 0 && (
          <WeeklyActivity
            title="Time by weekday"
            caption="Total minutes in this period"
            week={weekdays.map(({ label, ms }) => ({ day: label, minutes: ms / 60000 }))}
          />
        )}
      </div>
      <Goals data={data} />
    </section>
  );
}
