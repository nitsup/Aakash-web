import { NextRequest, NextResponse } from "next/server";
import { getTrustedClientIp } from "@/lib/auth/client-ip";
import { checkEndpointRateLimit } from "@/lib/auth/rate-limit";
import { verifyTurnstileToken } from "@/lib/auth/turnstile";
import { getAppSiteUrl } from "@/lib/supabase/env";

const maxBodyBytes = 4096;

function failure(status: number) {
  return NextResponse.json(
    {
      error:
        "Google sign-in was cancelled or couldn't be completed. Please try again.",
    },
    {
      status,
      headers: { "Cache-Control": "private, no-store, max-age=0" },
    },
  );
}

async function readBoundedBody(request: NextRequest) {
  const reader = request.body?.getReader();
  if (!reader) {
    return "";
  }

  const decoder = new TextDecoder();
  let totalBytes = 0;
  let body = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) {
      return body + decoder.decode();
    }

    totalBytes += value.byteLength;
    if (totalBytes > maxBodyBytes) {
      await reader.cancel();
      return null;
    }
    body += decoder.decode(value, { stream: true });
  }
}

export async function POST(request: NextRequest) {
  let siteOrigin: string;
  try {
    siteOrigin = getAppSiteUrl();
  } catch {
    return failure(503);
  }

  if (request.headers.get("origin") !== siteOrigin) {
    return failure(403);
  }

  const contentType = request.headers.get("content-type") ?? "";
  if (!/^application\/x-www-form-urlencoded(?:\s*;|$)/i.test(contentType)) {
    return failure(415);
  }

  const contentLength = request.headers.get("content-length");
  if (contentLength && Number(contentLength) > maxBodyBytes) {
    return failure(413);
  }

  let ip: string;
  try {
    ip = await getTrustedClientIp();
    const limit = await checkEndpointRateLimit("oauth", ip, ip);
    if (!limit.allowed) {
      return failure(429);
    }
  } catch {
    return failure(503);
  }

  let body: string | null;
  try {
    body = await readBoundedBody(request);
  } catch {
    return failure(400);
  }

  if (body === null || body.length > maxBodyBytes) {
    return failure(413);
  }

  const parameters = new URLSearchParams(body);
  const keys = Array.from(parameters.keys());
  const tokens = parameters.getAll("captchaToken");
  if (
    keys.length !== 1 ||
    keys[0] !== "captchaToken" ||
    tokens.length !== 1 ||
    tokens[0].length === 0 ||
    tokens[0].length > 2048
  ) {
    return failure(400);
  }

  let captchaIsValid: boolean;
  try {
    captchaIsValid = await verifyTurnstileToken(tokens[0]);
  } catch {
    return failure(503);
  }

  if (!captchaIsValid) {
    return failure(400);
  }

  return new NextResponse(null, {
    status: 204,
    headers: { "Cache-Control": "private, no-store, max-age=0" },
  });
}
