import Link from "next/link";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ProgressSummary } from "@/components/rewards/progress";
import { Milestones } from "@/components/rewards/milestones";
import { personalRewards } from "@/lib/rewards/server";

export const metadata = { title: "Achievements" };
export default async function AchievementsPage() {
  const data = await personalRewards();
  return (
    <>
      <PageHeader
        title="Achievements"
        description={
          data
            ? "Your study milestones and daily progress · " + data.zone
            : "Your study milestones and daily progress."
        }
        action={
          <Button asChild variant="outline">
            <Link href="/planner">Open planner</Link>
          </Button>
        }
      />
      {!data ? (
        <Card className="p-5 text-sm" role="alert">
          Progress is unavailable. Check the rewards migration and refresh.
        </Card>
      ) : (
        <div className="space-y-7">
          <div className="space-y-3">
            <ProgressSummary data={data} />
            {!data.streak.days && (
              <p className="text-sm text-muted-foreground">
                Get started with a five-minute timer, a scheduled task, a quiz or a due flashcard.
              </p>
            )}
            <details className="rounded-xl border bg-card px-5 py-3 text-sm">
              <summary className="font-medium text-accent-foreground">How to earn XP</summary>
              <div className="mt-3 max-w-3xl space-y-2 leading-6 text-muted-foreground">
                <p>
                  Finish a timer with at least five active minutes for {data.rates.session} XP.
                  Complete a scheduled task for {data.rates.task} XP. Meet your daily goal for{" "}
                  {data.rates.goal} XP once per day.
                </p>
                <p>
                  Answer at least half a quiz for {data.rates.quiz} XP, plus {data.rates.high_score}{" "}
                  XP at 80% or higher. Only the first qualifying attempt per question set counts
                  each day.
                </p>
                <p>
                  Rate a due card to keep your streak. Clear a deck’s due queue for{" "}
                  {data.rates.deck} XP once per deck per day. Each activity type pays up to 12 times
                  a day.
                </p>
                <p>
                  Each milestone pays once. Level 2 starts at 100 XP, level 3 at 400 and level 4 at
                  900. Your next threshold is 100 × your current level squared.
                </p>
              </div>
            </details>
          </div>
          <Milestones data={data} />
        </div>
      )}
    </>
  );
}
