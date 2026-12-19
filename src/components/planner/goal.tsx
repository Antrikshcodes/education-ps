"use client";
import { useEffect, useState, useRef, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { GoalProgress } from "@/components/rewards/progress";
import { local } from "@/lib/planner/time";
import { rewardSchema, type Rewards, type Goal } from "@/lib/rewards/schema";
import { activityEvent, activitySaved, rewardRequest } from "@/lib/rewards/client";
import { field, label } from "./controls";

const choices = {
  schedule: "Today’s scheduled minutes",
  minutes: "Timed study minutes",
  tasks: "Tasks completed",
  questions: "Quiz questions answered",
  reviews: "Flashcard reviews",
};

export function PersonalGoal({ initial, now }: { initial: Rewards; now: string }) {
  const [data, setData] = useState(initial);
  const [editing, edit] = useState(false);
  const [metric, select] = useState<Goal["metric"]>(initial.goal.metric);
  const [busy, wait] = useState(false);
  const [error, fail] = useState("");
  const [zone, choose] = useState(initial.zone);
  const sequence = useRef(0);
  const day = local(now, data.zone).date;
  useEffect(() => {
    async function refresh() {
      const id = ++sequence.current;
      try {
        const value = await rewardRequest(rewardSchema);
        if (sequence.current === id) {
          setData(value);
          fail("");
        }
      } catch {
        if (sequence.current === id) fail("Progress may be outdated. Refresh to try again.");
      }
    }
    if (day !== data.today) void refresh();
    window.addEventListener(activityEvent, refresh);
    window.addEventListener("focus", refresh);
    return () => {
      window.removeEventListener(activityEvent, refresh);
      window.removeEventListener("focus", refresh);
    };
  }, [day, data.today]);
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const target = metric === "schedule" ? 1 : Number(new FormData(e.currentTarget).get("target"));
    fail("");
    wait(true);
    try {
      const value = await rewardRequest(rewardSchema, { action: "goal", metric, target, zone });
      sequence.current++;
      setData(value);
      edit(false);
      activitySaved();
    } catch (err) {
      fail(err instanceof Error ? err.message : "Couldn’t save your goal.");
    } finally {
      wait(false);
    }
  }
  return (
    <Card className="mb-5 gap-3 p-5">
      <div className="flex flex-wrap items-center gap-4">
        <div className="min-w-44 flex-1">
          <GoalProgress goal={data.goal} />
        </div>
        <p className="text-xs text-muted-foreground">
          {data.zone} · {data.goal.earned ? "Earned" : "Available"} +{data.rates.goal} XP
        </p>
        {!editing && (
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              select(data.goal.metric);
              choose(
                data.chooseZone ? Intl.DateTimeFormat().resolvedOptions().timeZone : data.zone,
              );
              edit(true);
            }}
          >
            Set daily goal
          </Button>
        )}
      </div>
      {editing && (
        <form onSubmit={save} className="space-y-3 border-t pt-4">
          <fieldset disabled={busy} className="flex min-w-0 flex-wrap items-end gap-3">
            <label className={label}>
              Daily target
              <select
                className={field}
                value={metric}
                onChange={(e) => select(e.target.value as Goal["metric"])}
              >
                {Object.entries(choices).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
            {metric !== "schedule" && (
              <label className={label}>
                Amount
                <input
                  className={field + " max-w-32 block"}
                  key={metric}
                  type="number"
                  name="target"
                  required
                  min={metric === "minutes" ? 5 : 1}
                  max={metric === "tasks" ? 12 : 720}
                  defaultValue={
                    metric === data.goal.metric
                      ? data.goal.target
                      : metric === "minutes"
                        ? 25
                        : metric === "tasks"
                          ? 3
                          : 10
                  }
                />
              </label>
            )}
            {data.chooseZone && (
              <label className={label}>
                Study time zone
                <select className={field} value={zone} onChange={(e) => choose(e.target.value)}>
                  {[...new Set([zone, "UTC", ...Intl.supportedValuesOf("timeZone")])].map((z) => (
                    <option key={z}>{z}</option>
                  ))}
                </select>
              </label>
            )}
            <Button type="submit">{busy ? "Saving…" : "Save goal"}</Button>
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                edit(false);
                fail("");
              }}
            >
              Cancel
            </Button>
          </fieldset>
          <p className="text-xs leading-5 text-muted-foreground">
            This goal repeats daily. Earn the bonus once a day.{" "}
            {metric === "schedule"
              ? "Complete today’s scheduled tasks today."
              : metric === "questions"
                ? "Answer at least half the questions. Each set counts once per day."
                : metric === "minutes"
                  ? "Finish timers with at least five active minutes."
                  : metric === "reviews"
                    ? "Only scheduled ratings count."
                    : "Each task counts on its first completion."}{" "}
            {data.chooseZone && "Your time zone stays fixed until you create a study plan."}
          </p>
        </form>
      )}
      {error && (
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
      )}
    </Card>
  );
}
