import { ArrowRight, Clock3 } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { materials } from "@/lib/demo";
import { cn } from "@/lib/utils";
import { SectionHeading } from "./section-heading";

export function ContinueLearning() {
  return (
    <section className="flex min-w-0 flex-col gap-3">
      <SectionHeading title="Continue Learning" href="/library" />
      <div className="grid grow gap-4 sm:grid-cols-2">
        {materials.slice(0, 2).map((item, i) => (
          <Card
            key={item.slug}
            className="gap-0 overflow-hidden p-0 transition-shadow hover:shadow-md"
          >
            <div
              className={cn(
                "relative isolate flex h-[84px] items-center overflow-hidden px-5",
                i === 0 ? "bg-[#eae5ff] text-[#5840b4]" : "bg-[#dff3f0] text-[#146b63]",
              )}
            >
              <div className="absolute inset-0 -z-10 opacity-20 [background-image:radial-gradient(currentColor_0.75px,transparent_0.75px)] [background-size:10px_10px]" />
              <div
                aria-hidden="true"
                className={cn(
                  "absolute inset-y-0 right-0 -z-10 w-[51%] bg-contain bg-center bg-no-repeat",
                  i === 0 ? "bg-[url('/surface.svg')]" : "bg-[url('/layers.svg')]",
                )}
              />
              <span className="rounded-full bg-white/95 px-3 py-1.5 text-xs font-medium">
                {item.course}
              </span>
            </div>
            <div className="flex grow flex-col p-5">
              <h3 className="text-[17px] tracking-[-.03em]">{item.title}</h3>
              <p className="mt-1.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                <Clock3 className="size-3.5" />
                Last studied {item.lastRead.toLowerCase()}
              </p>
              <div className="mt-auto flex items-center gap-3 pt-4">
                <div
                  aria-hidden="true"
                  className="h-1.5 flex-1 overflow-hidden rounded-full bg-neutral-100"
                >
                  <div
                    className={cn("h-full rounded-full", i === 0 ? "bg-primary" : "bg-teal-600")}
                    style={{ width: item.progress + "%" }}
                  />
                </div>
                <span className="text-xs font-semibold">
                  {item.progress}%<span className="sr-only"> complete</span>
                </span>
              </div>
              <Button variant="outline" className="group mt-4 h-9" asChild>
                <Link href={`/library/${item.slug}`}>
                  Continue<span className="sr-only"> {item.title}</span>
                  <ArrowRight className="transition-transform group-hover:translate-x-0.5" />
                </Link>
              </Button>
            </div>
          </Card>
        ))}
      </div>
    </section>
  );
}
