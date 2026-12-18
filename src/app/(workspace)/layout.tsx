import { PlanProvider } from "@/components/dashboard/plan-provider";
import { Sidebar } from "@/components/layout/sidebar";
import { WorkspaceHeader } from "@/components/layout/workspace-header";
import { requireViewer } from "@/lib/viewer";

export const dynamic = "force-dynamic";

export default async function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  const { name, avatarUrl } = await requireViewer();
  return (
    <div className="min-h-dvh bg-[#faf9f7] md:grid md:grid-cols-[4.75rem_minmax(0,1fr)] lg:grid-cols-[13.5rem_minmax(0,1fr)] xl:grid-cols-[15rem_minmax(0,1fr)]">
      <aside className="sticky top-0 hidden h-dvh overflow-y-auto border-r bg-background px-3 pt-5 pb-4 md:block lg:px-4">
        <Sidebar name={name} avatarUrl={avatarUrl} />
      </aside>
      <div className="min-w-0">
        <WorkspaceHeader name={name} avatarUrl={avatarUrl} />
        <main
          id="main"
          className="mx-auto w-full max-w-[85rem] px-4 py-5 sm:px-6 sm:py-6 xl:px-9 xl:py-7"
        >
          <PlanProvider>{children}</PlanProvider>
        </main>
      </div>
    </div>
  );
}
