"use client";

import { ArrowUpRight, CalendarDays, Ellipsis, BookOpen } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Popover, PopoverClose, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { Material } from "@/lib/demo";

export function MaterialActions({ item }: { item: Material }) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="size-9"
          aria-label={"Actions for " + item.title}
        >
          <Ellipsis className="size-5" />
        </Button>
      </PopoverTrigger>
      <PopoverContent aria-label={item.title + " actions"}>
        <div className="mb-1 border-b px-2.5 pt-1.5 pb-3">
          <p className="font-medium">{item.title}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            {item.progress}% complete · {item.lastRead}
          </p>
        </div>
        <PopoverClose asChild>
          <Link
            className="flex items-center gap-2 rounded-lg p-2.5 hover:bg-muted"
            href={`/library/${item.slug}`}
          >
            <BookOpen className="size-4" />
            Open material
            <ArrowUpRight className="ml-auto size-4" />
          </Link>
        </PopoverClose>
        <PopoverClose asChild>
          <Link className="flex items-center gap-2 rounded-lg p-2.5 hover:bg-muted" href="/planner">
            <CalendarDays className="size-4" />
            View study plan
          </Link>
        </PopoverClose>
      </PopoverContent>
    </Popover>
  );
}
