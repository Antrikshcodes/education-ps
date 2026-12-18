import { ArrowUpRight } from "lucide-react";
import { Brand } from "@/components/layout/brand";
import { MobileMenu } from "@/components/layout/mobile-menu";
import { Button } from "@/components/ui/button";
import Link from "next/link";

function Navigation() {
  return (
    <nav
      aria-label="Main"
      className="flex flex-col gap-6 text-[15px] font-medium text-muted-foreground md:flex-row md:gap-9"
    >
      <a className="transition-colors hover:text-primary" href="#features">
        Features
      </a>
      <a className="transition-colors hover:text-primary" href="#how-it-works">
        How it works
      </a>
      <a className="transition-colors hover:text-primary" href="#faq">
        FAQ
      </a>
    </nav>
  );
}

export function Header() {
  return (
    <header className="border-b border-border/80">
      <div className="container-page flex h-18 max-[380px]:w-[92%] items-center justify-between md:grid md:h-21 md:grid-cols-[1fr_auto_1fr]">
        <Brand />
        <div className="hidden md:block">
          <Navigation />
        </div>
        <div className="flex items-center gap-1 justify-self-end">
          <Button
            asChild
            variant="secondary"
            className="h-9 gap-1.5 px-3 text-[13px] sm:h-11 sm:gap-2 sm:px-5 sm:text-sm"
          >
            <Link href="/dashboard">
              Dashboard <ArrowUpRight />
            </Link>
          </Button>
          <MobileMenu>
            <Brand />
            <div className="mt-10">
              <Navigation />
            </div>
          </MobileMenu>
        </div>
      </div>
    </header>
  );
}
