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
    .select("full_name, avatar_url")
    .eq("id", user.id)
    .maybeSingle();
  const parsed = nameSchema.safeParse(profile?.full_name);
  const name = parsed.success ? parsed.data : "Student";
  const avatarUrl =
    typeof profile?.avatar_url === "string" &&
    profile.avatar_url.startsWith("https://") &&
    URL.canParse(profile.avatar_url)
      ? profile.avatar_url
      : undefined;
  return { avatarUrl, id: user.id, email: user.email, name, hasProfile: Boolean(profile) };
});
