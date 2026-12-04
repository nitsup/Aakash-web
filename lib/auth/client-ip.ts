import "server-only";

import { isIP } from "node:net";
import { headers } from "next/headers";

export class TrustedClientIpUnavailable extends Error {
  constructor() {
    super("A trusted client IP is unavailable.");
    this.name = "TrustedClientIpUnavailable";
  }
}

export async function getTrustedClientIp(): Promise<string> {
  if (process.env.NODE_ENV !== "production") {
    return "127.0.0.1";
  }

  if (process.env.VERCEL !== "1") {
    throw new TrustedClientIpUnavailable();
  }

  const forwardedIp = (await headers()).get("x-forwarded-for")?.trim();
  if (!forwardedIp || forwardedIp.includes(",") || isIP(forwardedIp) === 0) {
    throw new TrustedClientIpUnavailable();
  }

  return forwardedIp;
}
