import Image from "next/image";
import { Brand } from "@/components/layout/brand";
import { Card } from "@/components/ui/card";
import { siteOrigin, supabaseConfig } from "@/lib/env.server";
import { destination } from "@/lib/auth";
import { AuthForm } from "./auth-form";
import { RecoveryForm } from "./recovery-form";

export async function AuthPage({
  mode,
  searchParams,
}: {
  mode: "signup" | "login" | "forgot" | "reset";
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = await searchParams;
  const enabled = Boolean(supabaseConfig() && siteOrigin());
  return (
    <main
      id="main"
      className="flex min-h-dvh items-center justify-center bg-[#faf9f7] px-4 py-8 sm:px-8"
    >
      <Card className="grid w-full max-w-md gap-0 overflow-hidden rounded-[24px] p-0 lg:max-w-[60rem] lg:grid-cols-2">
        <div className="flex flex-col justify-center gap-6 px-6 py-9 sm:p-12 lg:min-h-[37rem]">
          <div className="mb-2">
            <Brand />
          </div>
          {!enabled ? (
            <>
              <h1 className="text-3xl">Account setup</h1>
              <p role="status" className="rounded-lg bg-accent p-4 text-sm text-accent-foreground">
                Account access is awaiting setup. Configure Supabase and the site URL using
                PROJECT.md.
              </p>
            </>
          ) : mode === "forgot" || mode === "reset" ? (
            <RecoveryForm reset={mode === "reset"} />
          ) : (
            <>
              {query.password === "updated" && (
                <p
                  role="status"
                  className="rounded-lg bg-accent p-3 text-sm text-accent-foreground"
                >
                  Password updated. Sign in with your new password.
                </p>
              )}
              <AuthForm
                signup={mode === "signup"}
                next={destination(query.next)}
                confirmationError={query.error === "confirmation"}
              />
            </>
          )}
        </div>
        <aside
          aria-hidden="true"
          className="hidden flex-col justify-between overflow-hidden bg-[#f1edff] pt-14 lg:flex"
        >
          <p className="px-12 text-[2.85rem] leading-[1.1] font-semibold tracking-[-0.055em]">
            Study smarter.
            <br />
            <em className="font-display font-normal text-primary">Learn deeper.</em>
          </p>
          <Image
            src="/study-desk.webp"
            alt=""
            width={1536}
            height={1024}
            sizes="(min-width: 1024px) 32rem, 1px"
            className="my-auto w-full mix-blend-multiply"
          />
        </aside>
      </Card>
    </main>
  );
}
