import { personalRewards } from "@/lib/rewards/server";
import { StudyPlan } from "@/components/dashboard/study-plan";
import { Workspace } from "@/components/planner/workspace";
import { snapshot } from "@/lib/planner/store";
import { requireViewer } from "@/lib/viewer";
import { serverClient } from "@/lib/supabase/server";
export const metadata = { title: "Planner" };
export default async function PlannerPage({ searchParams }: PageProps<"/planner">) {
  await requireViewer();
  const [data, rewards] = await Promise.all([
    snapshot(await serverClient("read")),
    personalRewards(),
  ]);
  const { task } = await searchParams;
  return (
    <>
      {data ? (
        <Workspace
          key={data.revision}
          initial={data}
          rewards={rewards}
          requested={typeof task === "string" ? task : undefined}
        />
      ) : (
        <div>
          <h1 className="text-3xl">Study planner</h1>
          <p role="alert" className="mt-4 text-sm">
            Couldn’t load your calendar. Check the planner migrations and refresh.
          </p>
        </div>
      )}
      <details className="mt-8 space-y-3 text-sm text-muted-foreground">
        <summary className="cursor-pointer">
          Sample checklist · shared with the sample dashboard
        </summary>
        <p>These example tasks reset on refresh and stay separate from your schedule.</p>
        <StudyPlan />
      </details>
    </>
  );
}
