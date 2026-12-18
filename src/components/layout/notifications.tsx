"use client";

import { Bell, CalendarDays, ChartColumn } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverClose, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

export function Notifications() {
  const [read, setRead] = useState(false);
  return (
    <Popover
      onOpenChange={(open) => {
        if (open) setRead(true);
      }}
    >
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative"
          aria-label={read ? "Notifications" : "Notifications, 2 unread"}
        >
          <Bell className="size-5" strokeWidth={1.8} />
          {!read && (
            <span className="absolute top-2 right-2 size-2 rounded-full bg-primary ring-2 ring-white" />
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent aria-label="Notifications" className="w-72">
        <h2 className="px-3 py-2 text-base">Notifications</h2>
        <PopoverClose asChild>
          <Link href="/planner" className="flex gap-3 rounded-lg p-3 hover:bg-muted">
            <CalendarDays className="size-5 shrink-0 text-primary" />
            <span>
              Explore the planner
              <span className="mt-1 block text-xs text-muted-foreground">
                Try a sample day with four sessions.
              </span>
            </span>
          </Link>
        </PopoverClose>
        <PopoverClose asChild>
          <Link href="/analytics" className="flex gap-3 rounded-lg p-3 hover:bg-muted">
            <ChartColumn className="size-5 shrink-0 text-amber-600" />
            <span>
              Preview learning activity
              <span className="mt-1 block text-xs text-muted-foreground">
                See a sample week of study statistics.
              </span>
            </span>
          </Link>
        </PopoverClose>
      </PopoverContent>
    </Popover>
  );
}
