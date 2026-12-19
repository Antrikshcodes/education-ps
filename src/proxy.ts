import { NextResponse, type NextRequest } from "next/server";
import type { CookieOptions } from "@supabase/ssr";
import { requestClient } from "@/lib/supabase/server";
import { destination } from "@/lib/auth";

export async function proxy(request: NextRequest) {
  const pending = new Map<string, { value: string; options: CookieOptions }>();
  const headers = new Headers({ "Cache-Control": "private, no-store" });
  const client = requestClient({
    getAll: () => request.cookies.getAll(),
    setAll(values, cacheHeaders) {
      for (const { name, value, options } of values) {
        request.cookies.set(name, value);
        pending.set(name, { value, options });
      }
      for (const [name, value] of Object.entries(cacheHeaders)) headers.set(name, value);
    },
  });
  const user = client && (await client.auth.getUser()).data.user;
  const url = request.nextUrl.clone();
  const authPage = url.pathname === "/login" || url.pathname === "/signup";
  let response: NextResponse;
  if (url.pathname === "/forgot-password") {
    response = NextResponse.next({ request });
  } else if (!user && url.pathname === "/reset-password") {
    url.pathname = "/forgot-password";
    url.search = "";
    response = NextResponse.redirect(url, 303);
  } else if (!user && !authPage) {
    const next = destination(url.pathname);
    url.pathname = "/login";
    url.search = "";
    url.searchParams.set("next", next);
    response = NextResponse.redirect(url, 303);
  } else if (user && authPage && request.method === "GET") {
    url.pathname = destination(url.searchParams.get("next"));
    url.search = "";
    response = NextResponse.redirect(url, 303);
  } else {
    response = NextResponse.next({ request });
  }
  for (const [name, { value, options }] of pending) response.cookies.set(name, value, options);
  headers.forEach((value, name) => response.headers.set(name, value));
  return response;
}

export const config = {
  matcher: [
    "/dashboard/:path*",
    "/library/:path*",
    "/planner/:path*",
    "/analytics/:path*",
    "/achievements/:path*",
    "/settings/:path*",
    "/ai-tutor/:path*",
    "/quizzes/:path*",
    "/flashcards/:path*",
    "/login",
    "/signup",
    "/forgot-password",
    "/reset-password",
  ],
};
