import "server-only";

// Optional until the corresponding integrations ship. Never serialize these values.
export const serverEnv = {
  supabaseServiceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY,
  anthropicApiKey: process.env.ANTHROPIC_API_KEY,
} as const;
