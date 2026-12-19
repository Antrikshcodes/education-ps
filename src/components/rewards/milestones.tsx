import {
  Award,
  BookOpenCheck,
  CalendarCheck,
  Check,
  ClipboardCheck,
  Clock3,
  Flame,
  Layers,
  LockKeyhole,
  Target,
  Timer,
  type LucideIcon,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import type { Achievement, Rewards } from "@/lib/rewards/schema";
import { Meter } from "./progress";

const icons: Record<string, LucideIcon> = {
  timer: Timer,
  quiz: ClipboardCheck,
  plan: CalendarCheck,
  cards: Layers,
  flame: Flame,
  target: Target,
  book: BookOpenCheck,
  clock: Clock3,
};
function Milestone({ item, date }: { item: Achievement; date: Intl.DateTimeFormat }) {
  const Icon = icons[item.icon] ?? Award;
  const earned = item.unlocked;
  return (
    <Card
      className={
        "min-w-0 gap-4 p-5 transition-colors hover:border-primary/30 " +
        (earned ? "border-primary/25" : "shadow-none")
      }
    >
      <div className="flex items-center justify-between gap-2">
        <span
          className={
            "grid size-10 place-items-center rounded-xl " +
            (earned ? "bg-accent text-accent-foreground" : "bg-muted text-muted-foreground")
          }
        >
          <Icon className="size-5" aria-hidden />
        </span>
        <span
          className={
            "rounded-full px-2.5 py-1 text-xs font-medium " +
            (earned ? "bg-accent text-accent-foreground" : "bg-muted text-muted-foreground")
          }
        >
          +{item.reward} XP
        </span>
      </div>
      <div className="grow">
        <h3 className="text-base">{item.name}</h3>
        <p className="mt-1 text-sm leading-5 text-muted-foreground">{item.description}</p>
      </div>
      {earned ? (
        <p className="flex items-center gap-1.5 text-xs font-medium text-accent-foreground">
          <Check className="size-4" />
          Unlocked <time dateTime={earned}>{date.format(new Date(earned))}</time>
        </p>
      ) : (
        <div className="space-y-2">
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <LockKeyhole className="size-3.5" />
            Locked
            <span className="ml-auto tabular-nums">
              {item.progress} / {item.target}
              {item.metric === "minutes" ? " min" : ""}
            </span>
          </p>
          <Meter label={item.name} value={item.progress} max={item.target} />
        </div>
      )}
    </Card>
  );
}
export function Milestones({ data }: { data: Rewards }) {
  const date = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: data.zone });
  const categories = [
    ...new Set([
      "Learning",
      "Consistency",
      "Performance",
      "Progress",
      ...data.achievements.map((a) => a.category),
    ]),
  ];
  return categories.map((category) => {
    const items = data.achievements.filter((a) => a.category === category);
    if (!items.length) return null;
    return (
      <section key={category} className="space-y-3">
        <div className="flex items-baseline gap-3">
          <h2 className="text-xl">{category}</h2>
          <span className="text-xs text-muted-foreground">
            {items.filter((a) => a.unlocked).length} / {items.length}
          </span>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {items.map((item) => (
            <Milestone key={item.id} item={item} date={date} />
          ))}
        </div>
      </section>
    );
  });
}
