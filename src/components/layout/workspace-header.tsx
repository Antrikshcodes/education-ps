import { Sun } from "lucide-react";
import Link from "next/link";
import { Avatar } from "./avatar";
import { MaterialSearch } from "./material-search";
import { MobileMenu } from "./mobile-menu";
import { Notifications } from "./notifications";
import { Sidebar } from "./sidebar";

export function WorkspaceHeader({ name, avatarUrl }: { name: string; avatarUrl?: string }) {
  return (
    <header className="border-b bg-white">
      <div className="mx-auto flex max-w-[85rem] flex-wrap items-center gap-x-2 gap-y-3 px-4 py-3 sm:flex-nowrap sm:gap-4 sm:px-6 sm:py-4 xl:px-9">
        <MobileMenu>
          <Sidebar name={name} avatarUrl={avatarUrl} />
        </MobileMenu>
        <p className="mr-auto flex items-center gap-2 text-sm font-medium tracking-[-.02em] sm:text-base">
          <Sun className="hidden size-5 text-amber-500 md:block" />
          <span className="max-w-[32vw] truncate sm:max-w-[18vw]">
            Hello, {name.split(/\s+/)[0]}
          </span>
        </p>
        <div className="order-last flex w-full sm:order-none sm:w-auto sm:max-w-[22rem] sm:flex-1">
          <MaterialSearch />
        </div>
        <Notifications />
        <Link
          href="/settings"
          className="rounded-full transition-shadow hover:ring-4 hover:ring-accent"
          aria-label="Open profile settings"
        >
          <Avatar name={name} avatarUrl={avatarUrl} />
        </Link>
      </div>
    </header>
  );
}
