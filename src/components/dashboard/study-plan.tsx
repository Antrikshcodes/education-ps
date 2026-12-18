"use client";

import { Check } from "lucide-react";
import { Card } from "@/components/ui/card";
import { sessions } from "@/lib/demo";
import { cn } from "@/lib/utils";
import { usePlan } from "./plan-provider";

export function StudyPlan() {
  const { completed, toggle } = usePlan();
  const done = completed.filter(Boolean).length;
  const percent = Math.round((100 * done) / sessions.length);

  return (
    <Card className="grow justify-between gap-3 p-5">
      <div>
        <div className="flex items-center justify-between gap-2 text-[13px] font-medium">
          <p aria-live="polite">
            {done} of {sessions.length} tasks complete
          </p>
          <span className="text-accent-foreground">{percent}%</span>
        </div>
        <div aria-hidden="true" className="mt-3 h-1.5 overflow-hidden rounded-full bg-accent">
          <div
            className="h-full rounded-full bg-primary transition-[width] duration-300"
            style={{ width: percent + "%" }}
          />
        </div>
      </div>
      <ol className="divide-y">
        {sessions.map(({ title, time, duration }, i) => (
          <li key={title}>
            <label className="group flex min-h-[51px] cursor-pointer items-center gap-3 py-2">
              <span className="relative grid size-[18px] shrink-0 place-items-center">
                <input
                  type="checkbox"
                  className="peer size-full cursor-pointer appearance-none rounded-[5px] border border-neutral-300 transition-colors checked:border-primary checked:bg-primary group-hover:border-primary"
                  checked={completed[i]}
                  onChange={() => toggle(i)}
                />
                <Check
                  aria-hidden="true"
                  className="pointer-events-none absolute size-3.5 text-white opacity-0 peer-checked:opacity-100"
                  strokeWidth={3}
                />
              </span>
              <span
                className={cn(
                  "text-[13px] font-medium xl:text-sm",
                  completed[i] && "text-muted-foreground line-through",
                )}
              >
                {title}
                <span className="mt-0.5 block text-xs font-normal text-muted-foreground">
                  {time}
                </span>
              </span>
              <span className="ml-auto shrink-0 text-xs text-muted-foreground">{duration} min</span>
            </label>
          </li>
        ))}
      </ol>
    </Card>
  );
}
