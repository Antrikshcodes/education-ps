import { NextResponse, type NextRequest } from "next/server";
import { serverClient } from "@/lib/supabase/server";
import { siteOrigin } from "@/lib/env.server";

export async function GET(request: NextRequest) {
  const origin = siteOrigin();
  const headers = { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" };
  if (!origin) return new NextResponse("Account setup is incomplete.", { status: 503, headers });
  const code = request.nextUrl.searchParams.get("code");
  const client = await serverClient("write");
  if (client && code && code.length <= 2048) {
    const { error, data } = await client.auth.exchangeCodeForSession(code);
    if (!error && data.session) {
      // The SDK records the recovery flow alongside the PKCE verifier.
      const recovery = "redirectType" in data && data.redirectType === "recovery";
      return NextResponse.redirect(origin + (recovery ? "/reset-password" : "/dashboard"), {
        headers,
      });
    }
  }
  return NextResponse.redirect(origin + "/login?error=confirmation", { headers });
}
