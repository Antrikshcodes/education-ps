import { StudyPlan } from "@/components/dashboard/study-plan";
import { PageHeader } from "@/components/layout/page-header";

export const metadata = { title: "Planner" };

export default function PlannerPage() {
  return (
    <>
      <PageHeader
        title="Study planner"
        description="Preview a sample day. Scheduling and reminders are coming later."
      />
      <StudyPlan />
    </>
  );
}
