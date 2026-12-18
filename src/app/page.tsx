import { ArrowRight, CircleChevronDown, Sparkles } from "lucide-react";
import Link from "next/link";
import { Features } from "@/components/landing/features";
import { Guide } from "@/components/landing/guide";
import { Header } from "@/components/landing/header";
import { HeroArt } from "@/components/landing/hero-art";
import { Brand } from "@/components/layout/brand";
import { Button } from "@/components/ui/button";

export default function Home() {
  return (
    <>
      <Header />
      <main id="main">
        <section className="container-page grid items-center gap-12 py-14 sm:py-18 lg:grid-cols-[1fr_1.04fr] lg:gap-6 lg:py-[clamp(5rem,7.2vw,7.25rem)]">
          <div className="flex flex-col items-center text-center lg:items-start lg:text-left">
            <div className="inline-flex items-center gap-2 rounded-full border border-violet-200/70 bg-violet-50 px-3.5 py-1.5 text-[13px] font-medium text-accent-foreground">
              <Sparkles className="size-4" />
              AI-powered learning
            </div>
            <h1 className="mt-6 text-[clamp(2.55rem,10.7vw,5rem)] leading-[1.04] font-[650] tracking-[-0.065em] lg:text-[clamp(3.5rem,5.55vw,4.8rem)]">
              Study smarter.
              <br />
              <em className="font-display text-[1.1em] font-normal tracking-[-0.055em] text-primary">
                Learn{" "}
                <span className="relative inline-block">
                  deeper.
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 240 14"
                    fill="none"
                    className="absolute -bottom-[0.09em] left-0 w-full text-violet-300"
                  >
                    <path
                      d="M2 12Q108 -5 236 8Q117 2 22 13"
                      stroke="currentColor"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                    />
                  </svg>
                </span>
              </em>
            </h1>
            <p className="mt-8 max-w-[29rem] text-[17px] leading-[1.65] tracking-[-0.015em] text-muted-foreground sm:text-[19px]">
              Turn your PDFs into personalized notes, flashcards, and quizzes. Ask your AI tutor for
              help whenever you get stuck.
            </p>
            <div className="mt-8 flex w-full flex-col gap-3 min-[480px]:w-auto min-[480px]:flex-row">
              <Button asChild size="lg" className="group">
                <Link href="/dashboard">
                  Open dashboard{" "}
                  <ArrowRight className="size-[18px] transition-transform group-hover:translate-x-0.5" />
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline">
                <a href="#how-it-works">
                  <CircleChevronDown className="size-[19px]" /> How it works
                </a>
              </Button>
            </div>
          </div>
          <HeroArt />
        </section>
        <Features />
        <Guide />
      </main>
      <footer className="border-t">
        <div className="container-page flex items-center justify-between py-8">
          <Brand />
          <Button variant="link" asChild>
            <Link href="/dashboard">
              Open dashboard <ArrowRight />
            </Link>
          </Button>
        </div>
      </footer>
    </>
  );
}
