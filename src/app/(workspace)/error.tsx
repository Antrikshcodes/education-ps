"use client";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export default function WorkspaceError({ reset }: { reset: () => void }) {
  return (
    <Card className="mx-auto mt-8 max-w-md items-start gap-4 p-6">
      <div role="alert">
        <h1 className="text-xl">We couldn’t load this page</h1>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          Check your connection and try again. If you just saved something, check its status before
          submitting again.
        </p>
      </div>
      <Button onClick={reset}>
        <RefreshCw />
        Try again
      </Button>
    </Card>
  );
}
