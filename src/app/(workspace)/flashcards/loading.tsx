export default function Loading() {
  return (
    <div role="status" className="mx-auto max-w-4xl space-y-5">
      <span className="text-sm text-muted-foreground">Loading flashcards…</span>
      <div className="h-32 rounded-xl bg-muted motion-safe:animate-pulse" />
      <div className="h-72 rounded-xl bg-muted motion-safe:animate-pulse" />
    </div>
  );
}
