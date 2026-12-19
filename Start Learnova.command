#!/bin/zsh
# Local launch from Finder or Terminal. Next loads configuration from .env.local.
set -eu
cd "${0:A:h}"
export PATH="$PATH:/opt/homebrew/bin:/usr/local/bin"
export NEXT_TELEMETRY_DISABLED=1

if ! command -v node >/dev/null || ! command -v npm >/dev/null; then
  echo "Install Node.js 24 and npm, then reopen this launcher."
  exit 1
fi
if ! node -e 'const [major,minor]=process.versions.node.split(".").map(Number);process.exit(major>22 || (major===22 && minor>=18) ? 0 : 1)'; then
  echo "Learnova needs Node.js 22.18 or newer. Use Node.js 24 for PDF processing."
  exit 1
fi
if lsof -nP -iTCP:3000 -sTCP:LISTEN >/dev/null 2>&1; then
  echo "Port 3000 is in use. Check http://localhost:3000 first."
  echo "If another server is using this port, stop it in its Terminal and reopen this launcher."
  exit 1
fi

if [[ ! -x node_modules/.bin/next ]]; then
  echo "Installing Learnova dependencies..."
  npm ci
fi

node --input-type=module <<'JS'
import env from "@next/env";
env.loadEnvConfig(process.cwd());
const conf = process.env;
if (conf.SITE_URL !== "http://localhost:3000") {
  console.error("Set SITE_URL=http://localhost:3000 in .env.local for this local server.");
  process.exit(1);
}
if (!conf.NEXT_PUBLIC_SUPABASE_URL || !(conf.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || conf.NEXT_PUBLIC_SUPABASE_ANON_KEY)) {
  console.error("Add the Supabase URL and publishable key to .env.local. See PROJECT.md.");
  process.exit(1);
}
if (!conf.SUPABASE_SERVICE_ROLE_KEY) console.warn("Missing server key. Private PDF uploads and planner changes are unavailable.");
if (!conf.ANTHROPIC_API_KEY?.trim() || !conf.ANTHROPIC_MODEL?.trim()) {
  console.warn("AI generation is off. Add ANTHROPIC_API_KEY and ANTHROPIC_MODEL to .env.local and restart to enable it.");
}
JS

if [[ ! -f .next/BUILD_ID ]] || [[ -n "$(find src workers public package.json package-lock.json next.config.ts tsconfig.json postcss.config.mjs -newer .next/BUILD_ID -print -quit)" ]]; then
  echo "Building Learnova..."
  npm run build
fi
echo "Keep this Terminal open. When ready, visit http://localhost:3000/login"
echo "Press Control+C here to stop Learnova."
exec npm start -- --hostname 127.0.0.1 --port 3000
