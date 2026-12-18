"use client";
import { useEffect, useState } from "react";
import { Pause, Play, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import type { Snapshot, Task } from "@/lib/planner/schema";
import { elapsed, minute, unfinished } from "@/lib/planner/time";
import { type Submit } from "./controls";

export function duration(ms: number) {
  const seconds = Math.floor(ms / 1000);
  return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
}
export function Timer({ data, busy, submit }: { data: Snapshot; busy: boolean; submit: Submit }) {
  const session = data.sessions.find((s) => s.state !== "finished");
  const task = data.tasks.find((t) => t.id === session?.task_id);
  const [extra, setExtra] = useState(0);
  const running = session?.state === "running";
  useEffect(() => {
    if (!running) return;
    const start = performance.now();
    const tick = () => setExtra(performance.now() - start);
    const interval = setInterval(tick, 500);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [running, data.now]);
  if (!task || !session) return null;
  const spent = elapsed(session, Date.parse(data.now) + extra);
  const target = session.target_minutes * minute;
  return (
    <Card className="gap-3 border-primary/25 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-accent-foreground">
            {running ? "Studying" : "Paused"} · {session.target_minutes} min goal
          </p>
          <h2 className="mt-1 text-lg [overflow-wrap:anywhere]">{task.title}</h2>
        </div>
        <span role="timer" className="text-3xl font-medium tracking-tight tabular-nums">
          {duration(spent)}
        </span>
      </div>
      <div className="h-1.5 rounded-full bg-accent">
        <div
          className="h-full rounded-full bg-primary"
          style={{ width: Math.min(100, (100 * spent) / target) + "%" }}
        />
      </div>
      {spent >= target && (
        <p role="status" className="text-sm">
          Goal reached. Finish when you’re ready to stop tracking.
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          disabled={busy}
          variant="outline"
          onClick={() =>
            submit({ action: "timer", id: task.id, event: running ? "pause" : "resume" })
          }
        >
          {running ? (
            <>
              <Pause />
              Pause
            </>
          ) : (
            <>
              <Play />
              Resume
            </>
          )}
        </Button>
        <Button
          disabled={busy}
          onClick={() => submit({ action: "timer", id: task.id, event: "finish" })}
        >
          <Check />
          Finish session
        </Button>
      </div>
    </Card>
  );
}
export function StartTimer({ data, task, submit }: { data: Snapshot; task: Task; submit: Submit }) {
  const prior = data.sessions.find((s) => s.task_id === task.id);
  if (prior)
    return (
      <p className="text-sm">
        {prior.state === "finished"
          ? "Time studied · " + duration(prior.elapsed_ms)
          : "Use the timer above your schedule to manage this session."}
      </p>
    );
  if (!unfinished(task)) return null;
  if (data.sessions.some((s) => s.state !== "finished"))
    return <p className="text-sm">Finish the active timer before starting another.</p>;
  return (
    <form
      className="flex flex-wrap items-end gap-3 border-t pt-4"
      onSubmit={(e) => {
        e.preventDefault();
        submit({
          action: "timer",
          event: "start",
          id: task.id,
          minutes: Number(new FormData(e.currentTarget).get("minutes")),
        });
      }}
    >
      <label className="text-sm font-medium">
        Timer goal (minutes)
        <Input
          className="mt-2 max-w-36"
          name="minutes"
          type="number"
          required
          min={5}
          max={240}
          defaultValue={task.duration_minutes}
        />
      </label>
      <Button>
        <Play />
        Start session
      </Button>
    </form>
  );
}
