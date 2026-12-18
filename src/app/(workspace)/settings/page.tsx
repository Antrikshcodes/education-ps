import { LogOut } from "lucide-react";
import { signOut } from "@/app/auth/actions";
import { ProfileForm } from "@/components/auth/profile-form";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { supabaseConfig } from "@/lib/env.server";
import { requireViewer } from "@/lib/viewer";

export const metadata = { title: "Settings" };

export default async function SettingsPage({ searchParams }: PageProps<"/settings">) {
  const viewer = await requireViewer();
  const config = supabaseConfig();
  const query = await searchParams;
  return (
    <>
      <PageHeader title="Settings" description="Manage your profile and account." />
      <Card className="max-w-xl">
        <CardContent className="space-y-6">
          <div>
            <h2 className="text-xl">Your profile</h2>
            <p className="mt-1 text-sm break-all text-muted-foreground">{viewer.email}</p>
          </div>
          {viewer.hasProfile && config ? (
            <ProfileForm config={config} id={viewer.id} name={viewer.name} />
          ) : (
            <p role="alert" className="text-sm text-destructive">
              Your profile is unavailable. Refresh to try again.
            </p>
          )}
          <form action={signOut} className="border-t pt-5">
            {query.error === "reset-signout" && (
              <p role="alert" className="mb-3 text-sm text-destructive">
                Password saved, but we couldn’t sign you out everywhere. Please sign out here.
              </p>
            )}
            {query.error === "signout" && (
              <p role="alert" className="mb-3 text-sm text-destructive">
                Sign-out failed. Please try again.
              </p>
            )}
            <Button variant="outline" type="submit">
              <LogOut /> Sign out
            </Button>
          </form>
        </CardContent>
      </Card>
    </>
  );
}
