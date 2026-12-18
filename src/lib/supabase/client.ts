"use client";

import { createBrowserClient } from "@supabase/ssr";

export type PublicConfig = { url: string; key: string };

export function browserClient({ url, key }: PublicConfig) {
  return createBrowserClient(url, key, {
    cookieOptions: { secure: window.location.protocol === "https:", sameSite: "lax" },
  });
}
