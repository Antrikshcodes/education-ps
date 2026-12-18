import { Summary } from "@/components/flashcards/summary";
import { overview } from "@/lib/flashcards/store";
import { QuizHistory } from "@/components/quiz/history";
import { summaryFields } from "@/lib/quiz/store";
import Link from "next/link";
import { BookOpen, CalendarDays, ChartColumn, Files, type LucideIcon } from "lucide-react";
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

type DocumentSummary = { id: string; title: string; progress: number; status: string };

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
        detail="Readings you start will appear here. Upload a PDF or open a sample in your library."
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
              href={`/library/${item.id}`}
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
  const documents = () =>
    client
      ?.from("documents")
      .select("id,title,progress,status", { count: "exact" })
      .eq("user_id", viewer.id);
  const [flashcards, quizzes, recent, current] = await Promise.all([
    client ? overview(client) : null,
    client
      ?.from("quiz_sessions")
      .select(summaryFields)
      .eq("user_id", viewer.id)
      .not("settings", "is", null)
      .order("created_at", { ascending: false })
      .limit(3),
    documents()?.order("created_at", { ascending: false }).limit(3),
    documents()
      ?.gt("progress", 0)
      .lt("progress", 100)
      .order("updated_at", { ascending: false })
      .limit(2),
  ]);
  return (
    <>
      <section className="flex min-w-0 flex-col gap-3">
        <SectionHeading title="Continue Learning" href="/library" label="Explore library" />
        <DocumentPanel items={current?.data ?? null} resume />
      </section>
      <section className="flex min-w-0 flex-col gap-3">
        <SectionHeading title="Today’s Study Plan" href="/planner" label="Sample plan" />
        <EmptyPanel
          icon={CalendarDays}
          title="Your day is open"
          detail="Try the sample planner to see how checklists work."
        />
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
        <SectionHeading title="Learning Activity" href="/analytics" label="Sample week" />
        <EmptyPanel
          icon={ChartColumn}
          title="No activity to chart yet"
          detail="Weekly activity will appear once session tracking is available."
        />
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
