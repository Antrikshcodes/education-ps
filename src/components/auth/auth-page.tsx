import { Brand } from "@/components/layout/brand";
import { Card } from "@/components/ui/card";
import { siteOrigin, supabaseConfig } from "@/lib/env.server";
import { destination } from "@/lib/auth";
import { AuthForm } from "./auth-form";

export async function AuthPage({
  signup,
  searchParams,
}: {
  signup: boolean;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = await searchParams;
  return (
    <main
      id="main"
      className="flex min-h-dvh flex-col items-center justify-center gap-8 bg-[#faf9f7] px-4 py-12"
    >
      <Brand />
      <Card className="w-full max-w-[26rem] gap-6 p-6 sm:p-9">
        <AuthForm
          signup={signup}
          next={destination(query.next)}
          enabled={Boolean(supabaseConfig() && siteOrigin())}
          confirmationError={query.error === "confirmation"}
        />
      </Card>
    </main>
  );
}
