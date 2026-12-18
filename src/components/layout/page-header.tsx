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
    <header className="mb-8 flex flex-wrap items-center justify-between gap-5">
      <div>
        <h1 className="text-3xl tracking-[-0.045em] sm:text-4xl">{title}</h1>
        <p className="mt-2 text-[15px] leading-6 text-muted-foreground">{description}</p>
      </div>
      {action}
    </header>
  );
}
