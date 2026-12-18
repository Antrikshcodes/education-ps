import { ArrowUpRight } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";

export function SectionHeading({
  title,
  href,
  label = "View all",
}: {
  title: string;
  href: Route;
  label?: string;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-2">
      <h2 className="text-[18px] tracking-[-.035em] sm:text-[20px]">{title}</h2>
      <Link
        href={href}
        className="inline-flex items-center gap-1 py-1.5 text-[13px] font-medium text-accent-foreground hover:underline"
      >
        {label}
        <span className="sr-only"> for {title}</span>
        <ArrowUpRight className="size-3.5" />
      </Link>
    </div>
  );
}
