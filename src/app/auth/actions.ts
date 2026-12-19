"use server";

import type { AuthError } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { z } from "zod";
import { destination, nameSchema } from "@/lib/auth";
import { siteOrigin } from "@/lib/env.server";
import { serverClient } from "@/lib/supabase/server";

const credentials = z.object({
  email: z.string().trim().max(254).pipe(z.email()),
  password: z.string().min(1).max(256),
});

// Do not pass provider messages, addresses or account existence to the browser.
function accountError(error: AuthError, signup: boolean) {
  if (error.code === "over_email_send_rate_limit")
    return "The email delivery limit has been reached. Check your inbox before trying again later.";
  if (error.status === 429) return "Too many attempts. Please wait before trying again.";
  if (!error.status || error.status >= 500 || error.code === "request_timeout")
    return "We couldn’t reach the account service. Check your connection and try again shortly.";
  if (signup) {
    if (error.code === "email_address_not_authorized")
      return "This site can only send confirmation emails to approved addresses. Use an approved email or contact the site owner.";
    if (error.code === "weak_password") return "Choose a stronger password and try again.";
    if (error.code === "email_address_invalid") return "Check your email address and try again.";
    if (error.code === "signup_disabled") return "New signups are temporarily closed.";
    return "We couldn’t create the account. Check your details or try signing in.";
  }
  return "Sign-in failed. Check your email, password and email confirmation.";
}

export async function authenticate(
  _previous: { error?: string; sent?: boolean },
  form: FormData,
): Promise<{ error?: string; sent?: boolean }> {
  const input = credentials.safeParse(Object.fromEntries(form));
  if (!input.success) return { error: "Enter a valid email address and password." };
  const client = await serverClient("write");
  if (!client) return { error: "Account access is temporarily unavailable." };
  const next = destination(form.get("next"));

  if (form.get("mode") === "signup") {
    const name = nameSchema.safeParse(form.get("name"));
    if (!name.success) return { error: "Enter a name between 1 and 80 characters." };
    if (input.data.password.length < 8)
      return { error: "Use at least 8 characters for your password." };
    const origin = siteOrigin();
    if (!origin) return { error: "Email confirmation is not configured yet." };
    const { data, error } = await client.auth.signUp({
      ...input.data,
      options: {
        data: { full_name: name.data },
        emailRedirectTo: origin + "/auth/callback",
      },
    });
    if (error) return { error: accountError(error, true) };
    if (!data.session) return { sent: true };
  } else {
    const { error } = await client.auth.signInWithPassword(input.data);
    if (error) return { error: accountError(error, false) };
  }
  redirect(next);
}

export async function signOut() {
  const client = await serverClient("write");
  if (client) {
    const { error } = await client.auth.signOut({ scope: "local" });
    if (error) redirect("/settings?error=signout");
  }
  redirect("/login");
}

type RecoveryState = { sent?: boolean; error?: string };

export async function requestReset(
  _previous: RecoveryState,
  form: FormData,
): Promise<RecoveryState> {
  const email = credentials.shape.email.safeParse(form.get("email"));
  if (!email.success) return { error: "Enter a valid email address." };
  const origin = siteOrigin();
  const client = await serverClient("write");
  if (!origin || !client) return { error: "Password recovery is temporarily unavailable." };

  const { error } = await client.auth.resetPasswordForEmail(email.data, {
    redirectTo: origin + "/auth/callback",
  });
  if (error?.status === 429) return { error: "Please wait a few minutes before trying again." };
  if (error && (!error.status || error.status >= 500)) {
    return { error: "We couldn’t send the email. Try again shortly." };
  }
  // Do not disclose whether the address belongs to an account.
  return { sent: true };
}

export async function updatePassword(
  _previous: RecoveryState,
  form: FormData,
): Promise<RecoveryState> {
  const input = z
    .object({
      password: z.string().min(8).max(256),
      confirm: z.string().max(256),
    })
    .safeParse(Object.fromEntries(form));
  if (!input.success) return { error: "Choose a password with 8 to 256 characters." };
  if (input.data.password !== input.data.confirm) return { error: "The passwords don’t match." };

  const client = await serverClient("write");
  if (!client || !(await client.auth.getUser()).data.user) {
    return { error: "Your session expired. Request a new link." };
  }
  const { error } = await client.auth.updateUser({ password: input.data.password });
  if (error)
    return { error: "Couldn’t save that password. Try a different one or request a fresh link." };
  const { error: signOutError } = await client.auth.signOut({ scope: "global" });
  if (signOutError) redirect("/settings?error=reset-signout");
  redirect("/login?password=updated");
}
