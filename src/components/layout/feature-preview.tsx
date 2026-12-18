import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { PageHeader } from "./page-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export function FeaturePreview({
  title,
  icon: Icon,
  description,
}: {
  title: string;
  icon: LucideIcon;
  description: string;
}) {
  return (
    <>
      <PageHeader title={title} description="Feature preview" />
      <Card className="items-center gap-4 px-5 py-16 text-center">
        <span className="grid size-14 place-items-center rounded-xl bg-accent text-primary">
          <Icon />
        </span>
        <h2 className="text-xl">Coming soon</h2>
        <p className="max-w-md text-sm leading-6 text-muted-foreground">{description}</p>
        <Button asChild variant="outline">
          <Link href="/library">Browse sample materials</Link>
        </Button>
      </Card>
    </>
  );
}
