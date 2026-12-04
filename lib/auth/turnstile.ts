import "server-only";

import { getAppSiteUrl, getTurnstileSiteKey } from "@/lib/supabase/env";

type TurnstileResponse = {
  success?: unknown;
  hostname?: unknown;
};

export async function verifyTurnstileToken(token: string): Promise<boolean> {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  const siteKey = getTurnstileSiteKey();
  if (!secret || !siteKey || token.length === 0 || token.length > 2048) {
    return false;
  }

  let expectedHostname: string;
  try {
    expectedHostname = new URL(getAppSiteUrl()).hostname;
  } catch {
    return false;
  }

  try {
    const response = await fetch(
      "https://challenges.cloudflare.com/turnstile/v0/siteverify",
      {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ secret, response: token }),
        cache: "no-store",
        signal: AbortSignal.timeout(5000),
      },
    );

    if (!response.ok) {
      return false;
    }

    const result = (await response.json()) as TurnstileResponse;
    return result.success === true && result.hostname === expectedHostname;
  } catch {
    return false;
  }
}
