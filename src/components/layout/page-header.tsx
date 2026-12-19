export function PageHeader({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <header className="mb-6 flex flex-wrap items-center justify-between gap-4 sm:mb-8 sm:gap-5">
      <div className="min-w-0">
        <h1 className="text-3xl tracking-[-0.045em] sm:text-4xl">{title}</h1>
        <p className="mt-2 text-[15px] leading-6 text-muted-foreground">{description}</p>
      </div>
      {action}
    </header>
  );
}
