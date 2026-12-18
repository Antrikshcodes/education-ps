import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { serverClient } from "@/lib/supabase/server";
import { nameSchema } from "@/lib/auth";

export const requireViewer = cache(async () => {
  const client = await serverClient("read");
  if (!client) redirect("/login");
  const {
    data: { user },
    error,
  } = await client.auth.getUser();
  if (error || !user) redirect("/login");

  const { data: profile } = await client
    .from("profiles")
    .select("display_name")
    .eq("id", user.id)
    .maybeSingle();
  const parsed = nameSchema.safeParse(profile?.display_name);
  const name = parsed.success ? parsed.data : "Student";
  return { id: user.id, email: user.email, name, hasProfile: Boolean(profile) };
});
