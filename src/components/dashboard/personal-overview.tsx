import { personalRewards } from "@/lib/rewards/server";
import { ProgressSummary } from "@/components/rewards/progress";
import { personalReport } from "@/lib/analytics/report";
import { duration } from "@/components/analytics/format";
import { plus } from "@/lib/planner/time";
import { WeeklyActivity } from "./weekly-activity";
import { Daily } from "@/components/planner/daily";
import { snapshot } from "@/lib/planner/store";
import { Summary } from "@/components/flashcards/summary";
import { overview } from "@/lib/flashcards/store";
import { QuizHistory } from "@/components/quiz/history";
import { summaryFields } from "@/lib/quiz/store";
import Link from "next/link";
import { BookOpen, ChartColumn, Files, type LucideIcon } from "lucide-react";
import { requireViewer } from "@/lib/viewer";
import { serverClient } from "@/lib/supabase/server";
import { Card } from "@/components/ui/card";
import { SectionHeading } from "./section-heading";

function EmptyPanel({
  icon: Icon,
  title,
  detail,
}: {
  icon: LucideIcon;
  title: string;
  detail: string;
}) {
  return (
    <Card className="min-h-44 grow items-center justify-center gap-2 p-5 text-center">
      <span className="mb-1 grid size-10 place-items-center rounded-xl bg-accent text-primary">
        <Icon className="size-5" />
      </span>
      <h3 className="text-base">{title}</h3>
      <p className="max-w-sm text-sm leading-6 text-muted-foreground">{detail}</p>
    </Card>
  );
}

type DocumentSummary = {
  id: string;
  title: string;
  progress: number;
  reading_page: number | null;
  status: string;
};

function DocumentPanel({ items, resume }: { items: DocumentSummary[] | null; resume: boolean }) {
  if (!items)
    return (
      <Card role="alert" className="p-6 text-sm">
        Couldn’t load your materials. Refresh to try again.
      </Card>
    );
  if (!items.length) {
    return resume ? (
      <EmptyPanel
        icon={BookOpen}
        title="Ready for your first reading?"
        detail="Mark a page as read in your PDF to pick up where you left off."
      />
    ) : (
      <EmptyPanel
        icon={Files}
        title="No materials yet"
        detail="Your latest course files will appear here."
      />
    );
  }
  return (
    <Card className="grow justify-center px-5">
      <ul className="divide-y">
        {items.map((item) => (
          <li key={item.id} className="flex items-center gap-3 py-3">
            <Files aria-hidden="true" className="size-5 shrink-0 text-primary" />
            <Link
              href={
                resume && item.reading_page
                  ? `/library/${item.id}?page=${item.reading_page}`
                  : `/library/${item.id}`
              }
              prefetch={false}
              className="min-w-0 flex-1 truncate text-sm font-medium hover:text-primary"
            >
              {item.title}
            </Link>
            <span className="text-xs text-muted-foreground">
              {resume ? item.progress + "% complete" : item.status}
            </span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

export async function PersonalOverview() {
  const viewer = await requireViewer();
  const client = await serverClient("read");
  const documents = (resume = false) =>
    client
      ?.from("documents")
      .select("id,title,progress,status,reading_page", resume ? {} : { count: "exact" })
      .eq("user_id", viewer.id);
  const [rewards, report, planner, flashcards, quizzes, recent, current] = await Promise.all([
    personalRewards(),
    personalReport("7"),
    snapshot(client ?? null),
    client ? overview(client) : null,
    client
      ?.from("quiz_sessions")
      .select(summaryFields)
      .eq("user_id", viewer.id)
      .not("settings", "is", null)
      .order("created_at", { ascending: false })
      .limit(3),
    documents()?.order("created_at", { ascending: false }).limit(3),
    documents(true)
      ?.eq("status", "ready")
      .gt("progress", 0)
      .lt("progress", 100)
      .order("updated_at", { ascending: false })
      .limit(2),
  ]);
  return (
    <>
      <div className="col-span-full">
        {rewards ? (
          <ProgressSummary data={rewards} compact />
        ) : (
          <Link className="text-sm text-muted-foreground hover:underline" href="/achievements">
            Achievements · Progress unavailable
          </Link>
        )}
      </div>
      <section className="flex min-w-0 flex-col gap-3">
        <SectionHeading title="Continue Learning" href="/library" label="Explore library" />
        <DocumentPanel items={current?.data ?? null} resume />
      </section>
      <section className="flex min-w-0 flex-col gap-3">
        <SectionHeading title="Today’s Study Plan" href="/planner" label="Open planner" />
        <Daily data={planner} />
      </section>
      <section className="flex min-w-0 flex-col gap-3">
        <SectionHeading
          title="Recent Materials"
          href="/library"
          label={
            recent?.count != null
              ? recent.count + (recent.count === 1 ? " document" : " documents")
              : "Library"
          }
        />
        <DocumentPanel items={recent?.data ?? null} resume={false} />
      </section>
      <section className="flex min-w-0 flex-col gap-3">
        <SectionHeading title="Learning Activity" href="/analytics" label="View analytics" />
        {report?.activity.range.ms ? (
          <WeeklyActivity
            title={duration(report.activity.range.ms)}
            caption="Last 7 days · minutes"
            week={Array.from({ length: 7 }, (_, i) => {
              const date = plus(report.activity.first, i);
              return {
                day: new Date(date).toLocaleDateString("en-GB", {
                  weekday: "short",
                  timeZone: "UTC",
                }),
                minutes: (report.days.find((d) => d.day === date)?.ms ?? 0) / 60000,
              };
            })}
          />
        ) : (
          <EmptyPanel
            icon={ChartColumn}
            title={report ? "No timed study this week" : "Analytics unavailable"}
            detail={
              report
                ? "Finish a timed session in the planner to track your study time."
                : "Check the analytics migration and refresh."
            }
          />
        )}
      </section>
      <section className="col-span-full flex min-w-0 flex-col gap-3">
        <SectionHeading title="Flashcards" href="/flashcards" label="My decks" />
        <Summary data={flashcards} />
      </section>
      <section className="col-span-full flex min-w-0 flex-col gap-3">
        <SectionHeading title="Recent quizzes" href="/quizzes" label="All quizzes" />
        <QuizHistory compact items={quizzes?.data ?? null} />
      </section>
    </>
  );
}
