import "server-only";

// Resolve configuration at request time. Only the two validated public fields
// below may cross a Server Component boundary.
const env = process.env;

export const serverEnv = {
  supabaseServiceRoleKey: env.SUPABASE_SERVICE_ROLE_KEY,
  get anthropicApiKey() {
    return env.ANTHROPIC_API_KEY?.trim();
  },
  get anthropicModel() {
    return env.ANTHROPIC_MODEL?.trim();
  },
} as const;

function origin(value?: string) {
  if (!value || !URL.canParse(value)) return null;
  const url = new URL(value);
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (url.protocol !== "https:" && !(local && url.protocol === "http:")) return null;
  if (url.username || url.password || url.pathname !== "/" || url.search || url.hash) return null;
  return url.origin;
}

// This checks the API key type only. User identity is verified by Supabase Auth.
function publicKey(key: string) {
  if (/^sb_publishable_[a-zA-Z0-9_-]+$/.test(key)) return true;
  const parts = key.split(".");
  if (parts.length !== 3) return false;
  try {
    return JSON.parse(Buffer.from(parts[1], "base64url").toString())?.role === "anon";
  } catch {
    return false;
  }
}

// An indexed lookup keeps Next.js from freezing empty public settings into
// a production build before the deployment environment is configured.
function readPublic(
  name:
    | "NEXT_PUBLIC_SUPABASE_URL"
    | "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"
    | "NEXT_PUBLIC_SUPABASE_ANON_KEY",
) {
  return env[name]?.trim();
}

export function supabaseConfig() {
  const url = origin(readPublic("NEXT_PUBLIC_SUPABASE_URL"));
  const key =
    readPublic("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY") ||
    readPublic("NEXT_PUBLIC_SUPABASE_ANON_KEY");
  return url && key && publicKey(key) ? { url, key } : null;
}

export function siteOrigin() {
  return origin(
    env.SITE_URL?.trim() || (env.NODE_ENV === "development" ? "http://localhost:3000" : undefined),
  );
}
