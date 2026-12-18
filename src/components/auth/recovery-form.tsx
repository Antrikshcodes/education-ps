"use client";

import { useActionState } from "react";
import Link from "next/link";
import { ArrowRight, MailCheck } from "lucide-react";
import { requestReset, updatePassword } from "@/app/auth/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function RecoveryForm({ reset }: { reset: boolean }) {
  const [state, action, pending] = useActionState(reset ? updatePassword : requestReset, {});
  return (
    <>
      <div role="status">
        {state.sent && <MailCheck className="mb-4 size-8 text-primary" />}
        <h1 className="text-3xl">
          {state.sent
            ? "Check your inbox"
            : reset
              ? "Choose a new password"
              : "Forgot your password?"}
        </h1>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          {state.sent
            ? "If this email is registered, a reset link will arrive shortly. Open it in this browser."
            : reset
              ? "Use at least 8 characters. After saving, sign in again on each device."
              : "Enter your account email and we’ll send you a reset link."}
        </p>
      </div>
      {!state.sent && (
        <form action={action} className="space-y-4">
          {reset ? (
            <>
              <label className="block text-sm font-medium">
                New password
                <Input
                  className="mt-2"
                  type="password"
                  name="password"
                  autoComplete="new-password"
                  minLength={8}
                  maxLength={256}
                  required
                />
              </label>
              <label className="block text-sm font-medium">
                Confirm new password
                <Input
                  className="mt-2"
                  type="password"
                  name="confirm"
                  autoComplete="new-password"
                  minLength={8}
                  maxLength={256}
                  required
                />
              </label>
            </>
          ) : (
            <label className="block text-sm font-medium">
              Email address
              <Input
                className="mt-2"
                name="email"
                type="email"
                maxLength={254}
                autoComplete="email"
                required
              />
            </label>
          )}
          {state.error && (
            <p role="alert" className="text-sm text-destructive">
              {state.error}
            </p>
          )}
          <Button type="submit" className="w-full" disabled={pending}>
            {pending ? "Please wait…" : reset ? "Save new password" : "Send reset link"}{" "}
            <ArrowRight />
          </Button>
        </form>
      )}
      <Link
        className="text-center text-sm font-medium text-accent-foreground hover:underline"
        href={reset ? "/forgot-password" : "/login"}
      >
        {reset ? "Request another link" : "Back to sign in"}
      </Link>
    </>
  );
}
