"use client";

import { useActionState } from "react";
import { ArrowRight, MailCheck } from "lucide-react";
import Link from "next/link";
import { authenticate } from "@/app/auth/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function AuthForm({
  signup,
  next,
  enabled,
  confirmationError,
}: {
  signup: boolean;
  next: string;
  enabled: boolean;
  confirmationError: boolean;
}) {
  const [state, action, pending] = useActionState(authenticate, {});
  if (state.sent) {
    return (
      <div className="space-y-4 text-center" role="status">
        <MailCheck className="mx-auto size-8 text-primary" />
        <h1 className="text-2xl">Check your inbox</h1>
        <p className="text-sm leading-6 text-muted-foreground">
          If confirmation is needed, open the email link in this browser to finish signing up.
          Already have an account? Sign in with your password.
        </p>
        <Button asChild>
          <Link href="/login">Back to sign in</Link>
        </Button>
      </div>
    );
  }
  return (
    <>
      <div>
        <h1 className="text-3xl">{signup ? "Create your account" : "Welcome back"}</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {signup ? "Set up your personal study space." : "Sign in to continue studying."}
        </p>
      </div>
      {!enabled ? (
        <p role="status" className="rounded-lg bg-accent p-4 text-sm text-accent-foreground">
          Account access is awaiting setup. Configure Supabase and the site URL using PROJECT.md.
        </p>
      ) : (
        <form action={action} className="space-y-4">
          <input type="hidden" name="mode" value={signup ? "signup" : "login"} />
          <input type="hidden" name="next" value={next} />
          {signup && (
            <label className="block text-sm font-medium">
              Full name
              <Input className="mt-2" name="name" autoComplete="name" required maxLength={80} />
            </label>
          )}
          <label className="block text-sm font-medium">
            Email address
            <Input
              className="mt-2"
              name="email"
              type="email"
              autoComplete="email"
              required
              maxLength={254}
            />
          </label>
          <label className="block text-sm font-medium">
            Password
            <Input
              className="mt-2"
              name="password"
              type="password"
              required
              maxLength={256}
              autoComplete={signup ? "new-password" : "current-password"}
              minLength={signup ? 8 : 1}
            />
            {signup && (
              <span className="mt-2 block text-xs font-normal text-muted-foreground">
                At least 8 characters
              </span>
            )}
          </label>
          {(state.error || confirmationError) && (
            <p role="alert" className="text-sm text-destructive">
              {state.error ||
                "This link could not be verified. Open the latest link in the browser you used to sign up, or try signing in."}
            </p>
          )}
          <Button className="w-full" disabled={pending} type="submit">
            {pending ? "Please wait…" : signup ? "Create account" : "Sign in"} <ArrowRight />
          </Button>
        </form>
      )}
      <p className="text-center text-sm text-muted-foreground">
        {signup ? "Already have an account?" : "New to Learnova?"}{" "}
        <Link
          className="font-medium text-accent-foreground hover:underline"
          href={{ pathname: signup ? "/login" : "/signup", query: { next } }}
        >
          {signup ? "Sign in" : "Create an account"}
        </Link>
      </p>
    </>
  );
}
