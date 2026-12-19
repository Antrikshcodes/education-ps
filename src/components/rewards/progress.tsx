import Link from "next/link";
import { RefreshProgress } from "./refresh";
import { ArrowUpRight, Award, Flame, Target } from "lucide-react";
import { Card } from "@/components/ui/card";
import type { Goal, Rewards } from "@/lib/rewards/schema";

export const units = {
  schedule: "scheduled min",
  minutes: "timed min",
  tasks: "tasks",
  questions: "questions",
  reviews: "reviews",
};
export function Meter({ label, value, max }: { label: string; value: number; max: number }) {
  return (
    <div
      className="h-1.5 overflow-hidden rounded-full bg-accent"
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuenow={Math.min(value, max)}
      aria-valuemax={max}
    >
      <div
        className="h-full rounded-full bg-primary motion-safe:transition-[width]"
        style={{ width: 100 * Math.min(value / max, 1) + "%" }}
      />
    </div>
  );
}
export function GoalProgress({ goal }: { goal: Goal }) {
  const { done, target, metric, earned } = goal;
  return (
    <div className="min-w-0 space-y-2">
      <h3 className="flex items-center gap-2 text-sm">
        <Target className="size-4 text-primary" />
        Today’s goal
      </h3>
      {target > 0 ? (
        <>
          <Meter label="Today’s reward goal" value={done} max={target} />
          <p className="text-xs text-muted-foreground">
            {done} / {target} {units[metric]} ·{" "}
            {done >= target ? "Complete" : target - done + " left"}
            {earned && done < target ? " · XP earned" : ""}
          </p>
        </>
      ) : (
        <p className="text-xs leading-5 text-muted-foreground">
          No tasks scheduled. Set a personal target in the planner.
        </p>
      )}
    </div>
  );
}
export function unlocked(data: Rewards) {
  return data.achievements
    .filter((a) => a.unlocked)
    .sort((a, b) => Date.parse(b.unlocked!) - Date.parse(a.unlocked!));
}

export function ProgressSummary({ data, compact = false }: { data: Rewards; compact?: boolean }) {
  const { xp, streak, goal } = data;
  const recent = unlocked(data);
  return (
    <Card
      className="grid items-center gap-5 p-5 sm:grid-cols-2 lg:gap-6 xl:grid-cols-[1.2fr_1fr_1fr_1fr]"
      aria-label="Learning progress"
    >
      <RefreshProgress zone={data.zone} />
      <div className="min-w-0 space-y-2">
        <div className="flex flex-wrap items-baseline justify-between gap-x-2">
          <h2 className="text-lg">Level {xp.level}</h2>
          <span className="text-sm font-medium text-accent-foreground">
            {xp.total.toLocaleString("en-US")} XP
          </span>
        </div>
        <Meter
          label={"Progress to level " + (xp.level + 1)}
          value={xp.total - xp.start}
          max={xp.next - xp.start}
        />
        <p className="text-xs text-muted-foreground">
          {xp.next - xp.total} XP to level {xp.level + 1}
        </p>
      </div>
      <div className="space-y-1">
        <h3 className="flex items-center gap-2 text-sm">
          <Flame className="size-4 text-accent-foreground" />
          {streak.current}-day streak
        </h3>
        <p className="text-xs leading-5 text-muted-foreground">
          Best · {streak.longest} {streak.longest === 1 ? "day" : "days"}{" "}
          {streak.last === data.today
            ? " · Active today"
            : streak.current
              ? " · Study today to keep it"
              : ""}
        </p>
        {!compact && (
          <p className="text-xs text-muted-foreground">
            {streak.days} active {streak.days === 1 ? "day" : "days"} ·{" "}
            {streak.last ? "Last " + streak.last : "No activity yet"}
          </p>
        )}
      </div>
      <GoalProgress goal={goal} />
      <div className="min-w-0 space-y-1">
        {compact ? (
          <Link
            prefetch={false}
            className="flex items-center gap-1.5 text-sm font-semibold text-accent-foreground hover:underline"
            href="/achievements"
          >
            <Award className="size-4" />
            Achievements <ArrowUpRight className="size-4" />
          </Link>
        ) : (
          <h3 className="text-sm">
            {recent.length} of {data.achievements.length} unlocked
          </h3>
        )}
        <p className="text-xs leading-5 text-muted-foreground">
          {recent.length
            ? "Latest · " +
              recent
                .slice(0, 2)
                .map((a) => a.name)
                .join(" · ")
            : "Your first milestone starts with a study activity."}
        </p>
      </div>
    </Card>
  );
}
