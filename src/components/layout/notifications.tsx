"use client";
import { Award, Bell, CalendarDays, ChartColumn, Flame, Target, TrendingUp, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverClose, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { activityEvent, rewardRequest } from "@/lib/rewards/client";
import { notices, type Notice } from "@/lib/rewards/schema";

const icons = { achievement: Award, level: TrendingUp, streak: Flame, goal: Target };
const labels = {
  achievement: "Achievement unlocked",
  level: "Level up",
  streak: "Streak milestone",
  goal: "Daily goal",
};

export function Notifications() {
  const [history, setHistory] = useState<Notice[]>([]);
  const [toast, show] = useState<Notice[]>([]);
  const [read, setRead] = useState(true);
  const [error, fail] = useState(false);
  useEffect(() => {
    let active = true;
    let running = false;
    let pending = false;
    async function check() {
      if (running) {
        pending = true;
        return;
      }
      running = true;
      try {
        const items = await rewardRequest(notices, { action: "notifications" });
        if (!active) return;
        fail(false);
        setHistory(items);
        const fresh = items.filter((n) => n.fresh);
        if (fresh.length) {
          setRead(false);
          show((current) => [...fresh, ...current].slice(0, 8));
        }
      } catch {
        if (active) fail(true);
      } finally {
        running = false;
        if (active && pending) {
          pending = false;
          void check();
        }
      }
    }
    const first = setTimeout(check, 0);
    window.addEventListener(activityEvent, check);
    window.addEventListener("focus", check);
    return () => {
      active = false;
      clearTimeout(first);
      window.removeEventListener(activityEvent, check);
      window.removeEventListener("focus", check);
    };
  }, []);
  useEffect(() => {
    if (!toast.length) return;
    const hide = setTimeout(() => show([]), 8500);
    return () => clearTimeout(hide);
  }, [toast]);
  function dismiss() {
    show([]);
    setRead(true);
  }
  return (
    <>
      <Popover
        onOpenChange={(open) => {
          if (open) dismiss();
        }}
      >
        <PopoverTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            className="relative"
            aria-label={read ? "Notifications" : "Notifications, new rewards"}
          >
            <Bell className="size-5" strokeWidth={1.8} />
            {!read && (
              <span className="absolute top-2 right-2 size-2 rounded-full bg-primary ring-2 ring-white" />
            )}
          </Button>
        </PopoverTrigger>
        <PopoverContent
          aria-label="Notifications"
          className="max-h-[75dvh] w-[min(21rem,90vw)] overflow-auto"
        >
          <h2 className="px-3 py-2 text-base">Notifications</h2>
          {error ? (
            <p className="px-3 py-2 text-sm">Couldn’t refresh rewards.</p>
          ) : (
            !history.length && (
              <p className="px-3 py-2 text-sm text-muted-foreground">
                Your next milestone will appear here.
              </p>
            )
          )}
          {history.map((item) => {
            const Icon = icons[item.kind];
            return (
              <PopoverClose asChild key={item.at + item.message}>
                <Link href="/achievements" className="flex gap-3 rounded-lg p-3 hover:bg-muted">
                  <Icon className="size-5 shrink-0 text-primary" />
                  <span>
                    {item.message}
                    <span className="mt-1 block text-xs text-muted-foreground">
                      {labels[item.kind]} · {new Date(item.at).toLocaleDateString()}
                    </span>
                  </span>
                </Link>
              </PopoverClose>
            );
          })}
          <div className="mt-2 flex flex-wrap gap-2 border-t pt-2">
            <PopoverClose asChild>
              <Link
                href="/planner"
                className="flex items-center gap-2 rounded-lg p-2 text-sm hover:bg-muted"
              >
                <CalendarDays className="size-4" />
                Planner
              </Link>
            </PopoverClose>
            <PopoverClose asChild>
              <Link
                href="/analytics"
                className="flex items-center gap-2 rounded-lg p-2 text-sm hover:bg-muted"
              >
                <ChartColumn className="size-4" />
                Analytics
              </Link>
            </PopoverClose>
          </div>
        </PopoverContent>
      </Popover>
      <div
        role="status"
        aria-live="polite"
        className="fixed right-4 bottom-4 z-40 w-[min(22rem,calc(100vw-2rem))]"
      >
        {toast.length > 0 && (
          <div className="flex items-start gap-3 rounded-2xl border bg-card p-4 shadow-lg motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-2">
            <span className="rounded-xl bg-accent p-2 text-primary">
              <Award className="size-5" />
            </span>
            <Link className="flex-1 text-sm" href="/achievements" onClick={dismiss}>
              <strong>{toast.length === 1 ? labels[toast[0].kind] : "New milestones"}</strong>
              {toast.slice(0, 3).map((n) => (
                <span key={n.at + n.message} className="mt-1 block text-muted-foreground">
                  {n.message}
                </span>
              ))}
              {toast.length > 3 && (
                <span className="mt-1 block text-primary">View {toast.length - 3} more</span>
              )}
            </Link>
            <Button variant="ghost" size="icon" aria-label="Dismiss reward" onClick={dismiss}>
              <X />
            </Button>
          </div>
        )}
      </div>
    </>
  );
}
