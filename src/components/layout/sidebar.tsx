"use client";

import {
  Award,
  CalendarDays,
  ChartColumn,
  ClipboardCheck,
  ChevronRight,
  Layers,
  LayoutDashboard,
  LibraryBig,
  MessageCircleMore,
  Settings,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { Avatar } from "./avatar";
import { Brand } from "./brand";

const navigation = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/library", label: "My Library", icon: LibraryBig },
  { href: "/ai-tutor", label: "AI Tutor", icon: MessageCircleMore },
  { href: "/quizzes", label: "Quizzes", icon: ClipboardCheck },
  { href: "/planner", label: "Study Planner", icon: CalendarDays },
  { href: "/flashcards", label: "Flashcards", icon: Layers },
  { href: "/analytics", label: "Analytics", icon: ChartColumn },
  { href: "/achievements", label: "Achievements", icon: Award },
  { href: "/settings", label: "Settings", icon: Settings },
] as const;

export function Sidebar({ name, avatarUrl }: { name: string; avatarUrl?: string }) {
  const pathname = usePathname();

  return (
    <div className="flex min-h-full flex-col gap-7">
      <div className="flex pl-2 md:justify-center md:pl-0 lg:justify-start lg:pl-2">
        <Brand compact />
      </div>
      <nav aria-label="Workspace" className="space-y-1">
        {navigation.map(({ href, label, icon: Icon }) => {
          const active = pathname === href || pathname.startsWith(href + "/");
          return (
            <div key={href} className={href === "/settings" ? "mt-5 border-t pt-5" : undefined}>
              <Link
                href={href}
                title={label}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex items-center gap-3 rounded-lg px-3.5 py-3 text-sm font-medium transition-colors md:justify-center md:px-2 lg:justify-start lg:px-3.5",
                  active
                    ? "bg-accent text-accent-foreground"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                <Icon className="size-[19px] shrink-0" strokeWidth={1.85} />
                <span className="md:sr-only lg:not-sr-only">{label}</span>
              </Link>
            </div>
          );
        })}
      </nav>
      <div className="mt-auto border-t pt-4">
        <Link
          href="/settings"
          className="flex items-center gap-2.5 rounded-lg p-2 transition-colors hover:bg-muted md:justify-center lg:justify-start"
          aria-label="Student profile and settings"
        >
          <Avatar name={name} avatarUrl={avatarUrl} />
          <div className="min-w-0 truncate text-sm font-medium md:hidden lg:block">
            {name}
            <p className="text-xs leading-5 font-normal text-muted-foreground">My account</p>
          </div>
          <ChevronRight className="ml-auto size-4 text-muted-foreground md:hidden lg:block" />
        </Link>
      </div>
    </div>
  );
}
