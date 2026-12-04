import { NextRequest, NextResponse } from "next/server";
import { safeRedirectPath } from "@/lib/auth/redirects";
import { getAppSiteUrl } from "@/lib/supabase/env";
import { createActionClient } from "@/lib/supabase/server-action";

function redirectTo(path: string) {
  const response = NextResponse.redirect(new URL(path, getAppSiteUrl()));
  response.headers.set("Cache-Control", "private, no-store, max-age=0");
  response.headers.set("Referrer-Policy", "no-referrer");
  return response;
}

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  if (!code || code.length > 4096) {
    return redirectTo("/login?error=callback");
  }

  const supabase = await createActionClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);

  if (error) {
    return redirectTo("/login?error=callback");
  }

  const nextPath = safeRedirectPath(
    request.nextUrl.searchParams.get("next"),
    ["/account"],
    "/account",
  );
  return redirectTo(nextPath);
}
