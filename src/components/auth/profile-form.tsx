"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { nameSchema } from "@/lib/auth";
import { browserClient, type PublicConfig } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function ProfileForm({
  config,
  id,
  name,
}: {
  config: PublicConfig;
  id: string;
  name: string;
}) {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);

  return (
    <form
      className="space-y-4"
      onSubmit={async (event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        const parsed = nameSchema.safeParse(form.get("name"));
        if (!parsed.success) {
          setMessage("Enter a name between 1 and 80 characters.");
          return;
        }
        setPending(true);
        setMessage("");
        try {
          const { error, data } = await browserClient(config)
            .from("profiles")
            .update({ display_name: parsed.data })
            .eq("id", id)
            .select("id")
            .single();
          if (error || !data) {
            setMessage("Couldn’t save your name. Refresh and try again.");
            return;
          }
          setMessage("Name updated.");
          router.refresh();
        } catch {
          setMessage("Couldn’t reach your account. Try again.");
        } finally {
          setPending(false);
        }
      }}
    >
      <label className="block text-sm font-medium">
        Display name
        <Input
          className="mt-2"
          name="name"
          autoComplete="name"
          defaultValue={name}
          maxLength={80}
          required
        />
      </label>
      <Button type="submit" disabled={pending}>
        {pending ? "Saving…" : "Save changes"}
      </Button>
      <p role="status" className="text-sm text-muted-foreground">
        {message}
      </p>
    </form>
  );
}
