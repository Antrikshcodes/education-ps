export default function WorkspaceLoading() {
  return (
    <div role="status" className="space-y-6">
      <span className="sr-only">Loading your workspace…</span>
      <div aria-hidden="true" className="space-y-5 motion-safe:animate-pulse">
        <div className="h-8 w-2/5 max-w-64 rounded-lg bg-muted" />
        <div className="h-40 rounded-2xl border bg-card" />
        <div className="grid gap-5 md:grid-cols-2">
          <div className="h-48 rounded-2xl border bg-card" />
          <div className="h-48 rounded-2xl border bg-card" />
        </div>
      </div>
    </div>
  );
}
