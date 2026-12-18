import { Brand } from "@/components/layout/brand";
import { MobileMenu } from "@/components/layout/mobile-menu";
import { Sidebar } from "@/components/layout/sidebar";

export default function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh bg-muted md:grid md:grid-cols-[14rem_minmax(0,1fr)] xl:grid-cols-[16rem_minmax(0,1fr)]">
      <aside className="sticky top-0 hidden h-dvh overflow-y-auto border-r bg-background px-5 py-7 md:block">
        <Sidebar />
      </aside>
      <div className="flex items-center justify-between border-b bg-background px-5 py-3 md:hidden">
        <Brand />
        <MobileMenu>
          <Sidebar />
        </MobileMenu>
      </div>
      <main
        id="main"
        className="mx-auto w-full max-w-6xl px-5 py-8 sm:px-8 lg:px-10 lg:py-12 xl:px-14"
      >
        {children}
      </main>
    </div>
  );
}
