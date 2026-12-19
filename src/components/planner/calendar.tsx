"use client";
import { useState } from "react";
import { ChevronLeft, ChevronRight, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { Snapshot, Task } from "@/lib/planner/schema";
import { local, monday, overdue, plus, unfinished } from "@/lib/planner/time";
import { dateLabel, nice } from "./controls";
import { cn } from "@/lib/utils";

const views = ["Month", "Week", "Day", "Agenda"] as const;
const filters = [
  "All tasks",
  "Today",
  "This week",
  "Upcoming",
  "Overdue",
  "Pending",
  "In progress",
  "Completed",
  "Skipped",
] as const;
const colors = {
  critical: "bg-red-50 text-red-800",
  high: "bg-amber-50 text-amber-900",
  medium: "bg-accent text-accent-foreground",
  low: "bg-muted text-muted-foreground",
};
function month(date: string, offset: number) {
  const base = new Date(date.slice(0, 7) + "-01T12:00Z");
  base.setUTCMonth(base.getUTCMonth() + offset);
  return base.toISOString().slice(0, 10);
}
export function Schedule({
  data,
  open,
  add,
  initialDate,
}: {
  data: Snapshot;
  open: (id: string) => void;
  add: (date: string) => void;
  initialDate: string;
}) {
  const zone = data.plans[0].timezone;
  const today = local(data.now, zone).date;
  const [view, setView] = useState<(typeof views)[number]>("Week");
  const [filter, setFilter] = useState<(typeof filters)[number]>("All tasks");
  const [anchor, focus] = useState(initialDate);
  const week = monday(today);
  const start =
    view === "Month" ? monday(month(anchor, 0)) : view === "Week" ? monday(anchor) : anchor;
  const days = Array.from({ length: view === "Month" ? 42 : view === "Week" ? 7 : 1 }, (_, i) =>
    plus(start, i),
  );
  const items = data.tasks.map((task) => ({ ...local(task.scheduled_at, zone), task }));
  const matches = items.filter(({ date, task }) => {
    if (view !== "Agenda") return days.includes(date);
    switch (filter) {
      case "Today":
        return date === today;
      case "This week":
        return date >= week && date < plus(week, 7);
      case "Upcoming":
        return unfinished(task) && Date.parse(task.scheduled_at) > Date.parse(data.now);
      case "Overdue":
        return overdue(task, data.now);
      case "All tasks":
        return true;
      default:
        return nice(task.status) === filter;
    }
  });
  const jump = (direction: number) =>
    focus(
      view === "Month"
        ? month(anchor, direction)
        : plus(anchor, direction * (view === "Day" ? 1 : 7)),
    );
  const title =
    view === "Month"
      ? new Intl.DateTimeFormat("en-GB", {
          month: "long",
          year: "numeric",
          timeZone: "UTC",
        }).format(new Date(anchor))
      : view === "Day"
        ? dateLabel(anchor)
        : dateLabel(start) + " – " + dateLabel(plus(start, 6));
  function event(t: Task, time: string, compact: boolean) {
    const info = [
      time,
      t.duration_minutes + " min",
      t.title,
      t.subject,
      t.priority,
      nice(t.status),
    ].join(" · ");
    return (
      <button
        type="button"
        key={t.id}
        aria-label={info}
        title={info}
        onClick={() => open(t.id)}
        className={cn(
          "w-full min-w-0 rounded-lg text-left transition hover:shadow-control focus-visible:ring-2",
          compact
            ? "space-y-1 p-2 text-[11px]"
            : "flex flex-wrap items-center gap-3 border bg-card p-3 text-sm hover:border-primary/40",
          compact &&
            (t.status === "completed" ? "bg-emerald-50 text-emerald-900" : colors[t.priority]),
        )}
      >
        <span className={cn("block font-medium tabular-nums", !compact && "min-w-16")}>
          {time}
          <span className="block text-xs font-normal">{t.duration_minutes} min</span>
        </span>
        <span className="block min-w-0 flex-1 [overflow-wrap:anywhere]">
          <strong
            className={cn(
              "block font-semibold",
              compact && "line-clamp-2",
              t.status === "completed" && "line-through",
            )}
          >
            {t.title}
          </strong>
          <span className="block truncate">{t.subject}</span>
        </span>
        <span
          className={cn(
            "block text-xs",
            !compact && "rounded-md px-2 py-1",
            !compact && colors[t.priority],
          )}
        >
          {nice(t.priority)}
        </span>
        <span className="block text-xs">
          {t.status === "completed" && <CheckCircle2 className="mr-1 inline size-3" />}
          {overdue(t, data.now) ? "Overdue" : nice(t.status)}
        </span>
      </button>
    );
  }
  return (
    <Card className="gap-4 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl">Schedule</h2>
        <div className="flex flex-wrap rounded-lg bg-muted p-1">
          {views.map((v) => (
            <button
              key={v}
              aria-pressed={view === v}
              className="min-h-10 rounded-md px-2.5 py-2 text-xs font-medium text-muted-foreground aria-pressed:bg-background aria-pressed:text-primary aria-pressed:shadow-control sm:text-sm"
              onClick={() => setView(v)}
            >
              {v}
            </button>
          ))}
        </div>
      </div>
      {view === "Agenda" ? (
        <div className="flex flex-wrap gap-1">
          {filters.map((f) => (
            <button
              key={f}
              aria-pressed={filter === f}
              onClick={() => setFilter(f)}
              className="min-h-10 rounded-md px-2.5 py-2 text-xs font-medium hover:bg-muted aria-pressed:bg-accent aria-pressed:text-accent-foreground"
            >
              {f}
            </button>
          ))}
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p aria-live="polite" className="text-sm font-semibold">
            {title}
          </p>
          <div className="flex items-center">
            <Button
              size="icon"
              variant="ghost"
              aria-label="Previous period"
              onClick={() => jump(-1)}
            >
              <ChevronLeft />
            </Button>
            <Button size="sm" variant="outline" onClick={() => focus(today)}>
              Today
            </Button>
            <Button size="icon" variant="ghost" aria-label="Next period" onClick={() => jump(1)}>
              <ChevronRight />
            </Button>
          </div>
        </div>
      )}
      {(view === "Month" || view === "Week") && (
        <div className="grid grid-cols-7 overflow-hidden rounded-xl border">
          {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
            <span
              className="bg-muted py-2 text-center text-xs font-medium text-muted-foreground"
              key={d}
            >
              {d}
            </span>
          ))}
          {days.map((day) => {
            const events = matches.filter((m) => m.date === day);
            return (
              <div
                key={day}
                className={cn(
                  "min-w-0 space-y-1 border-t border-r p-0.5 nth-[7n]:border-r-0 xl:p-1.5",
                  view === "Week" ? "xl:min-h-44" : "xl:min-h-24",
                  view === "Month" && day.slice(0, 7) !== anchor.slice(0, 7) && "bg-muted/60",
                )}
              >
                <button
                  className="flex w-full flex-col items-center gap-0.5 rounded-lg py-1 hover:bg-muted"
                  aria-label={dateLabel(day) + ", " + events.length + " tasks"}
                  onClick={() => {
                    focus(day);
                    setView("Day");
                  }}
                >
                  <span
                    className={cn(
                      "grid size-7 place-items-center rounded-full text-xs font-medium",
                      day === today && "bg-primary text-white",
                    )}
                  >
                    {Number(day.slice(-2))}
                  </span>
                  <span
                    className={cn(
                      "mb-1 size-1.5 rounded-full xl:hidden",
                      events.length && "bg-primary",
                    )}
                  />
                </button>
                <div className="hidden space-y-1 xl:block">
                  {events
                    .slice(0, view === "Month" ? 2 : undefined)
                    .map(({ task, time }) => event(task, time, true))}
                  {view === "Month" && events.length > 2 && (
                    <button
                      className="text-xs text-primary"
                      onClick={() => {
                        focus(day);
                        setView("Day");
                      }}
                    >
                      +{events.length - 2} more
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
      <div
        className={cn(
          "space-y-2",
          (view === "Month" || view === "Week") && matches.length && "xl:hidden",
        )}
      >
        {matches.map(({ date, task, time }, i) => (
          <div key={task.id}>
            {date !== matches[i - 1]?.date && (
              <h3 className="pt-2 pb-2 text-xs text-muted-foreground">{dateLabel(date)}</h3>
            )}
            {event(task, time, false)}
          </div>
        ))}
        {!matches.length && (
          <p className="py-5 text-center text-sm text-muted-foreground">No tasks in this view.</p>
        )}
      </div>
      {view === "Day" && (
        <Button className="self-start" variant="outline" onClick={() => add(anchor)}>
          Add task for this day
        </Button>
      )}
      <p className="text-xs text-muted-foreground">
        Times in {zone} · Select a date for the day’s agenda.
      </p>
    </Card>
  );
}
