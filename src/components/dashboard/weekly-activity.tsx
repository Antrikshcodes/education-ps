import { Card } from "@/components/ui/card";
import { studyTime, studyWeek } from "@/lib/demo";
import { cn } from "@/lib/utils";

export function WeeklyActivity({
  week = studyWeek,
  title = studyTime,
  caption = "Last 7 days · minutes",
}: {
  week?: { day: string; minutes: number }[];
  title?: string;
  caption?: string;
} = {}) {
  const max = Math.max(...week.map(({ minutes }) => minutes), 1);
  return (
    <Card className="grow justify-between gap-6 p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-1.5">
        <p className="text-xl font-semibold tracking-tight">{title}</p>
        <p className="text-xs text-muted-foreground">{caption}</p>
      </div>
      <ul className="flex justify-between text-xs text-muted-foreground">
        {week.map(({ day, minutes }) => (
          <li key={day} className="group flex w-[12%] flex-col items-center gap-2">
            <span>
              {minutes > 0 && minutes < 1 ? "<1" : Math.floor(minutes).toLocaleString("en-US")}
              <span className="sr-only"> minutes</span>
            </span>
            <div className="flex h-24 w-[70%] max-w-10 items-end rounded-md bg-muted">
              <div
                className={cn(
                  "w-full rounded-md transition-colors group-hover:bg-primary",
                  minutes === max ? "bg-primary" : "bg-violet-300",
                )}
                style={{ height: (minutes / max) * 100 + "%" }}
              />
            </div>
            <span>{day}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}
