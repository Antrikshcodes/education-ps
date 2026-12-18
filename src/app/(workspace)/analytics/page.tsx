import { Statistics } from "@/components/dashboard/statistics";
import { WeeklyActivity } from "@/components/dashboard/weekly-activity";
import { PageHeader } from "@/components/layout/page-header";

export const metadata = { title: "Analytics" };

export default function AnalyticsPage() {
  return (
    <>
      <PageHeader title="Analytics" description="A week of sample study data." />
      <Statistics />
      <h2 className="mt-8 mb-4 text-xl">Learning Activity</h2>
      <WeeklyActivity />
    </>
  );
}
