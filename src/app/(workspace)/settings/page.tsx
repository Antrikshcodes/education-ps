import { SlidersHorizontal } from "lucide-react";
import Link from "next/link";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export const metadata = { title: "Settings" };

export default function SettingsPage() {
  return (
    <>
      <PageHeader title="Settings" description="Profile and study preferences" />
      <Card>
        <CardContent className="flex flex-col items-center gap-4 py-12 text-center">
          <div className="grid size-14 place-items-center rounded-xl bg-accent text-accent-foreground">
            <SlidersHorizontal />
          </div>
          <h2 className="text-xl">Preferences are coming soon</h2>
          <p className="max-w-sm text-sm leading-6 text-muted-foreground">
            This preview uses a sample profile. You’ll be able to set your own study goals when
            accounts are available.
          </p>
          <Button asChild variant="outline">
            <Link href="/dashboard">Back to dashboard</Link>
          </Button>
        </CardContent>
      </Card>
    </>
  );
}
