import { NextRequest, NextResponse } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { safeRedirectPath } from "@/lib/auth/redirects";
import { getAppSiteUrl } from "@/lib/supabase/env";
import { createActionClient } from "@/lib/supabase/server-action";

const allowedTypes = ["email", "recovery"] as const satisfies readonly EmailOtpType[];

function redirectTo(path: string) {
  const response = NextResponse.redirect(new URL(path, getAppSiteUrl()));
  response.headers.set("Cache-Control", "private, no-store, max-age=0");
  response.headers.set("Referrer-Policy", "no-referrer");
  return response;
}

export async function GET(request: NextRequest) {
  const tokenHash = request.nextUrl.searchParams.get("token_hash");
  const typeValue = request.nextUrl.searchParams.get("type");
  const type = allowedTypes.find((candidate) => candidate === typeValue);

  if (!tokenHash || tokenHash.length > 4096 || !type) {
    return redirectTo("/login?error=verification");
  }

  const isRecovery = type === "recovery";
  const nextPath = safeRedirectPath(
    request.nextUrl.searchParams.get("next"),
    isRecovery ? ["/reset-password"] : ["/account", "/dashboard"],
    isRecovery ? "/reset-password" : "/dashboard",
  );

  let verificationFailed = false;
  try {
    const supabase = await createActionClient();
    const { error } = await supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type,
    });
    verificationFailed = Boolean(error);
  } catch {
    verificationFailed = true;
  }

  if (verificationFailed) {
    return redirectTo("/login?error=verification");
  }

  return redirectTo(nextPath);
}
