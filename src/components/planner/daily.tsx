"use client";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { Snapshot } from "@/lib/planner/schema";
import { local, unfinished } from "@/lib/planner/time";
import { dateLabel, nice } from "./controls";
import { duration } from "./timer";

export function Daily({ data, open }: { data: Snapshot | null; open?: (id: string) => void }) {
  const zone = data?.plans[0]?.timezone;
  if (!data)
    return (
      <Card className="p-5 text-sm" role="alert">
        Planner unavailable. Check the database setup and refresh.
      </Card>
    );
  if (!zone)
    return (
      <Card className="grow items-center justify-center gap-2 p-5 text-center">
        <h3>Your day is open</h3>
        <p className="text-sm text-muted-foreground">
          Create a plan to see your schedule and next session.
        </p>
        <Button asChild size="sm" variant="outline">
          <Link href="/planner">Create study plan</Link>
        </Button>
      </Card>
    );
  const today = local(data.now, zone).date;
  const tasks = data.tasks.filter(
    (t) => local(t.scheduled_at, zone).date === today && t.status !== "skipped",
  );
  const remaining = tasks.filter(unfinished);
  const planned = tasks.reduce((sum, t) => sum + t.duration_minutes, 0);
  const done = tasks
    .filter((t) => t.status === "completed")
    .reduce((sum, t) => sum + t.duration_minutes, 0);
  const sessions = data.sessions.filter(
    (s) => s.ended_at && local(s.ended_at, zone).date === today,
  );
  const active = data.sessions.find((s) => s.state !== "finished");
  const next = active?.task_id ?? remaining[0]?.id;
  const percent = planned ? Math.round((100 * done) / planned) : 0;
  const deadlines = [
    ...data.plans.flatMap((p) => [
      { date: p.end_date, title: p.title + " · Target" },
      ...(p.exam_date ? [{ date: p.exam_date, title: p.subject + " · Exam" }] : []),
    ]),
    ...data.tasks.filter(unfinished).map((t) => ({ date: t.due_date, title: t.title })),
  ]
    .filter((d) => d.date >= today)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, 3);
  return (
    <Card className="grow gap-4 p-5">
      <div className="flex flex-wrap justify-between gap-2 text-sm font-medium">
        <span>
          {done} of {planned} planned minutes complete
        </span>
        <span className="text-primary">{remaining.length} remaining</span>
      </div>
      <div
        className="h-1.5 rounded-full bg-accent"
        role="progressbar"
        aria-label="Scheduled minutes completed"
        aria-valuenow={percent}
        aria-valuemax={100}
        aria-valuemin={0}
      >
        <div
          className="h-full rounded-full bg-primary transition-all"
          style={{ width: percent + "%" }}
        />
      </div>
      <div className="divide-y text-sm">
        {tasks.map((t) => {
          const content = (
            <>
              <span className="text-xs text-muted-foreground tabular-nums">
                {local(t.scheduled_at, zone).time}
              </span>
              <span className="min-w-0 flex-1 truncate">{t.title}</span>
              <span className="text-xs text-muted-foreground">{nice(t.status)}</span>
            </>
          );
          const style = "flex w-full items-center gap-3 py-3 text-left hover:text-primary";
          return open ? (
            <button key={t.id} onClick={() => open(t.id)} className={style}>
              {content}
            </button>
          ) : (
            <Link key={t.id} className={style} href={`/planner?task=${t.id}`}>
              {content}
            </Link>
          );
        })}
        {!tasks.length && <p className="text-muted-foreground">No sessions scheduled today.</p>}
      </div>
      <p className="text-xs text-muted-foreground">
        {sessions.length} timed sessions finished today ·{" "}
        {duration(sessions.reduce((sum, s) => sum + s.elapsed_ms, 0))} tracked
      </p>
      {next &&
        (open ? (
          <Button onClick={() => open(next)}>
            {active ? "View active session" : "Begin next session"}
          </Button>
        ) : (
          <Button asChild>
            <Link prefetch={false} href={active ? "/planner" : `/planner?task=${next}`}>
              {active ? "View active session" : "Begin next session"}
            </Link>
          </Button>
        ))}
      {!!deadlines.length && (
        <div className="space-y-2 border-t pt-3">
          <h3 className="text-sm">Upcoming deadlines</h3>
          {deadlines.map((d, i) => (
            <p key={i} className="flex justify-between gap-2 text-xs text-muted-foreground">
              <span className="truncate">{d.title}</span>
              <span className="shrink-0">{dateLabel(d.date)}</span>
            </p>
          ))}
        </div>
      )}
    </Card>
  );
}
