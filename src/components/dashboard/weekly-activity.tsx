import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { studyWeek } from "@/lib/demo";

export function WeeklyActivity() {
  const totalMinutes = studyWeek.reduce((sum, entry) => sum + entry.minutes, 0);
  const max = Math.max(...studyWeek.map(({ minutes }) => minutes), 1);

  return (
    <Card>
      <CardHeader>
        <h2 className="text-lg">Weekly activity</h2>
        <p className="text-sm text-muted-foreground">{totalMinutes / 60} hours studied</p>
      </CardHeader>
      <CardContent>
        <ul className="flex justify-between text-xs text-muted-foreground">
          {studyWeek.map(({ day, minutes }) => (
            <li key={day} className="flex flex-col items-center gap-2">
              <span>
                {minutes}
                <span className="sr-only"> minutes</span>
              </span>
              <div className="flex h-20 w-5 items-end rounded-md bg-muted sm:w-6">
                <div
                  className="w-full rounded-md bg-primary"
                  style={{ height: (minutes / max) * 100 + "%" }}
                />
              </div>
              <span>{day}</span>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
