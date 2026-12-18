"use client";

import { CalendarDays, LayoutDashboard, LibraryBig, Settings } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { Brand } from "./brand";

const navigation = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/library", label: "Library", icon: LibraryBig },
  { href: "/planner", label: "Planner", icon: CalendarDays },
  { href: "/settings", label: "Settings", icon: Settings },
] as const;

export function Sidebar() {
  const pathname = usePathname();

  return (
    <div className="flex h-full flex-col gap-10">
      <div className="pl-2">
        <Brand />
      </div>
      <nav aria-label="Workspace" className="space-y-1.5">
        {navigation.map(({ href, label, icon: Icon }) => {
          const active = pathname === href;
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex items-center gap-3 rounded-lg px-3 py-3 text-sm font-medium transition-colors",
                active
                  ? "bg-accent text-accent-foreground"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              <Icon className="size-[19px]" strokeWidth={1.8} />
              {label}
            </Link>
          );
        })}
      </nav>
      <div className="mt-auto flex items-center gap-3 border-t pt-5">
        <span
          aria-hidden="true"
          className="grid size-10 place-items-center rounded-full bg-accent text-sm font-semibold text-accent-foreground"
        >
          AM
        </span>
        <div className="text-sm font-medium">
          Aarav Mehta
          <p className="text-xs leading-5 font-normal text-muted-foreground">Demo student</p>
        </div>
      </div>
    </div>
  );
}
