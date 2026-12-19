import "server-only";
import { createServerClient, type CookieMethodsServer } from "@supabase/ssr";
import { cookies } from "next/headers";
import { siteOrigin, supabaseConfig } from "@/lib/env.server";

// Bound request-scoped and privileged calls without sharing credentials or cookies.
export function privateFetch(input: RequestInfo | URL, init?: RequestInit) {
  const timeout = AbortSignal.timeout(30000);
  return fetch(input, {
    ...init,
    cache: "no-store",
    signal: init?.signal ? AbortSignal.any([timeout, init.signal]) : timeout,
  });
}

export function requestClient(store: CookieMethodsServer) {
  const config = supabaseConfig();
  const origin = siteOrigin();
  if (!config || !origin) return null;
  return createServerClient(config.url, config.key, {
    cookies: store,
    global: {
      fetch: privateFetch,
    },
    cookieOptions: { secure: origin.startsWith("https:"), sameSite: "lax" },
  });
}

// Only actions and route handlers may write cookies. Proxy handles refresh
// before rendering a Server Component.
export async function serverClient(mode: "read" | "write") {
  const store = await cookies();
  return requestClient({
    getAll: () => store.getAll(),
    setAll(values) {
      if (mode === "write") {
        for (const { name, value, options } of values) store.set(name, value, options);
      }
    },
  });
}
