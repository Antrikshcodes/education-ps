import "server-only";
import { createClient } from "@supabase/supabase-js";
import { serverEnv, siteOrigin, supabaseConfig } from "@/lib/env.server";
import { serverClient } from "@/lib/supabase/server";

export const bucket = "learnova-documents";
export const privateHeaders = {
  "Cache-Control": "private, no-store",
  "Referrer-Policy": "no-referrer",
};

export function problem(error: string, status: number) {
  return Response.json({ error }, { status, headers: privateHeaders });
}

export function objectPath(owner: string, id: string) {
  return owner + "/" + id + "/source.pdf";
}

export async function authorize(request: Request) {
  const origin = siteOrigin();
  if (request.method !== "GET" && (!origin || request.headers.get("origin") !== origin)) {
    return problem("Use the Learnova site to make this request.", 403);
  }
  const client = await serverClient("write");
  if (!client) return problem("Account access is unavailable.", 503);
  const {
    data: { user },
    error,
  } = await client.auth.getUser();
  if (error && (!error.status || error.status >= 500) && error.name !== "AuthSessionMissingError")
    return problem("Couldn’t verify your account. Try again shortly.", 503);
  if (error || !user) return problem("Sign in again to continue.", 401);
  return { client, owner: user.id };
}

// Use only after verification. Never inherit the user's cookies or authorization
// header. All mutation queries must be scoped to the verified account and UUID.
export function documentWriter() {
  const config = supabaseConfig();
  const key = serverEnv.supabaseServiceRoleKey?.trim();
  if (!key || !config || key === config.key) return null;
  return createClient(config.url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: {
      fetch: (input, init) => {
        const timeout = AbortSignal.timeout(30000);
        return fetch(input, {
          ...init,
          cache: "no-store",
          signal: init?.signal ? AbortSignal.any([timeout, init.signal]) : timeout,
        });
      },
    },
  });
}
