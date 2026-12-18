import { ContinueLearning } from "@/components/dashboard/continue-learning";
import { MaterialList } from "@/components/dashboard/material-list";
import { SectionHeading } from "@/components/dashboard/section-heading";
import { Statistics } from "@/components/dashboard/statistics";
import { StudyPlan } from "@/components/dashboard/study-plan";
import { WeeklyActivity } from "@/components/dashboard/weekly-activity";
import { Welcome } from "@/components/dashboard/welcome";
import { Card } from "@/components/ui/card";
import { materials } from "@/lib/demo";

export const metadata = { title: "Dashboard" };

export default function DashboardPage() {
  return (
    <div className="space-y-5 sm:space-y-6">
      <Welcome />
      <Statistics />
      <div className="grid gap-x-6 gap-y-6 min-[1160px]:grid-cols-[minmax(0,1.9fr)_minmax(19rem,1fr)]">
        <ContinueLearning />
        <section className="flex flex-col gap-3">
          <SectionHeading title="Today’s Study Plan" href="/planner" label="Planner" />
          <StudyPlan />
        </section>
        <section className="flex min-w-0 flex-col gap-3">
          <SectionHeading title="Recent Materials" href="/library" />
          <Card className="grow justify-center p-5">
            <MaterialList items={materials.slice(0, 3)} />
          </Card>
        </section>
        <section className="flex flex-col gap-3">
          <SectionHeading title="Learning Activity" href="/analytics" label="Analytics" />
          <WeeklyActivity />
        </section>
      </div>
      <p className="text-center text-xs text-muted-foreground">
        Demo workspace · Sample study data
      </p>
    </div>
  );
}
