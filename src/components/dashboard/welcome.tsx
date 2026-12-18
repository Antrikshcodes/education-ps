import { ArrowRight, BookOpen, Upload } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { materials } from "@/lib/demo";

export function Welcome({ preview }: { preview: boolean }) {
  return (
    <section className="relative isolate overflow-hidden rounded-[20px] border border-violet-200/70 bg-[#f0ebff]">
      <Image
        src="/campus.webp"
        alt=""
        width={1920}
        height={640}
        preload
        unoptimized
        className="absolute inset-y-0 right-0 -z-10 hidden h-full w-[62%] max-w-[660px] object-cover object-top-right [mask-image:linear-gradient(to_right,transparent,#000_48%)] sm:block sm:opacity-75 lg:opacity-100"
      />
      <div className="px-5 pt-6 sm:px-7 sm:py-7 xl:px-9 xl:py-8">
        <h1 className="text-[30px] leading-tight font-[650] tracking-[-.045em] xl:text-[36px]">
          {preview ? "Sample dashboard" : "Welcome to Learnova"}
        </h1>
        <p className="mt-2 text-sm leading-6 text-[#544e69] sm:max-w-[53%] xl:text-[15px]">
          {preview
            ? "These readings, tasks and statistics are examples."
            : "Explore the library or take a tour of a sample study week."}
        </p>
        <div className="mt-5 flex flex-wrap gap-2.5 max-[460px]:flex-col">
          {preview ? (
            <>
              <Button className="group" asChild>
                <Link href={`/library/${materials[0].slug}`}>
                  Continue Learning{" "}
                  <ArrowRight className="transition-transform group-hover:translate-x-0.5" />
                </Link>
              </Button>
              <Button variant="outline" asChild>
                <Link href="/library">
                  <Upload /> Upload Material
                </Link>
              </Button>
              <Button asChild variant="link">
                <Link href="/dashboard">Exit sample</Link>
              </Button>
            </>
          ) : (
            <>
              <Button asChild>
                <Link href="/library">
                  <BookOpen /> My Library
                </Link>
              </Button>
              <Button asChild variant="outline">
                <Link href="/dashboard?preview=1">
                  View sample dashboard <ArrowRight />
                </Link>
              </Button>
            </>
          )}
        </div>
      </div>
      <Image
        src="/campus.webp"
        alt=""
        width={1920}
        height={640}
        unoptimized
        className="mt-1 h-auto w-full [mask-image:linear-gradient(to_bottom,transparent,#000_25%)] sm:hidden"
      />
    </section>
  );
}
