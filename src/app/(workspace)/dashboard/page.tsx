import { ArrowRight } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { MaterialList } from "@/components/dashboard/material-list";
import { StudyPlan } from "@/components/dashboard/study-plan";
import { WeeklyActivity } from "@/components/dashboard/weekly-activity";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { materials, sessions } from "@/lib/demo";

export const metadata = { title: "Dashboard" };

export default function DashboardPage() {
  const completed = sessions.filter((session) => session.done).length;
  return (
    <>
      <PageHeader
        title="Welcome back, Aarav"
        description="Here’s your study overview for this week."
        action={
          <span className="rounded-full border bg-background px-3 py-1.5 text-xs font-medium text-muted-foreground">
            Sample data
          </span>
        }
      />
      <div className="grid gap-6 lg:grid-cols-[1.15fr_1fr]">
        <section className="flex items-center justify-between gap-4 rounded-xl border border-violet-200/70 bg-accent p-7">
          <div>
            <p className="text-sm font-medium text-accent-foreground">Daily goal</p>
            <h2 className="mt-3 text-2xl">
              {completed} of {sessions.length} sessions complete
            </h2>
            <div aria-hidden="true" className="mt-5 flex max-w-56 gap-1.5">
              {sessions.map(({ title, done }) => (
                <div
                  key={title}
                  className={
                    done ? "h-2 flex-1 rounded-full bg-primary" : "h-2 flex-1 rounded-full bg-white"
                  }
                />
              ))}
            </div>
            <Button asChild className="mt-7">
              <Link href="/planner">
                View planner <ArrowRight />
              </Link>
            </Button>
          </div>
          <Image
            src="/study-desk.webp"
            width={1536}
            height={1024}
            unoptimized
            alt=""
            className="hidden w-2/5 mix-blend-multiply sm:block"
          />
        </section>
        <WeeklyActivity />
        <Card>
          <CardHeader className="flex items-center justify-between gap-1">
            <h2 className="text-lg">Recent materials</h2>
            <Button variant="link" size="sm" className="px-0" asChild>
              <Link href="/library">
                View all <ArrowRight />
              </Link>
            </Button>
          </CardHeader>
          <CardContent>
            <MaterialList items={materials.slice(0, 3)} />
          </CardContent>
        </Card>
        <StudyPlan
          action={<span className="text-xs text-muted-foreground">{sessions.length} sessions</span>}
        />
      </div>
    </>
  );
}
