import { CircleCheck, Clock3 } from "lucide-react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { sessions } from "@/lib/demo";

export function StudyPlan({ action }: { action?: React.ReactNode }) {
  return (
    <Card>
      <CardHeader className="flex items-center justify-between">
        <h2 className="text-lg">Today’s plan</h2>
        {action}
      </CardHeader>
      <CardContent>
        <ol className="divide-y">
          {sessions.map(({ title, time, duration, done }) => (
            <li key={title} className="flex items-center gap-3 py-4 first:pt-0 last:pb-0">
              {done ? (
                <CircleCheck className="size-5 shrink-0 text-emerald-600" />
              ) : (
                <Clock3 className="size-5 shrink-0 text-primary" />
              )}
              <div>
                <p className="text-sm font-medium">{title}</p>
                <p className="mt-1 text-xs leading-5 text-muted-foreground">
                  {time} · {duration} min{done && " · Completed"}
                </p>
              </div>
            </li>
          ))}
        </ol>
      </CardContent>
    </Card>
  );
}
