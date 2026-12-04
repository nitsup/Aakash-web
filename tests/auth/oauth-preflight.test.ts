import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({
  getTrustedClientIp: vi.fn(),
  checkEndpointRateLimit: vi.fn(),
  verifyTurnstileToken: vi.fn(),
}));

vi.mock("@/lib/auth/client-ip", () => ({
  getTrustedClientIp: mocks.getTrustedClientIp,
}));
vi.mock("@/lib/auth/rate-limit", () => ({
  checkEndpointRateLimit: mocks.checkEndpointRateLimit,
}));
vi.mock("@/lib/auth/turnstile", () => ({
  verifyTurnstileToken: mocks.verifyTurnstileToken,
}));
vi.mock("@/lib/supabase/env", () => ({
  getAppSiteUrl: () => "https://site.example.test",
}));

import { POST } from "@/app/auth/google/preflight/route";

function request(
  body = "captchaToken=valid-token",
  headers: Record<string, string> = {},
) {
  return new NextRequest(
    "https://site.example.test/auth/google/preflight",
    {
      method: "POST",
      headers: {
        origin: "https://site.example.test",
        "content-type": "application/x-www-form-urlencoded",
        ...headers,
      },
      body,
    },
  );
}

describe("Google OAuth server preflight", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getTrustedClientIp.mockResolvedValue("203.0.113.12");
    mocks.checkEndpointRateLimit.mockResolvedValue({ allowed: true });
    mocks.verifyTurnstileToken.mockResolvedValue(true);
  });

  it("rate limits by trusted IP and verifies Turnstile before allowing initiation", async () => {
    const response = await POST(request());

    expect(response.status).toBe(204);
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(mocks.checkEndpointRateLimit).toHaveBeenCalledWith(
      "oauth",
      "203.0.113.12",
      "203.0.113.12",
    );
    expect(mocks.verifyTurnstileToken).toHaveBeenCalledWith("valid-token");
    expect(mocks.verifyTurnstileToken).toHaveBeenCalledTimes(1);
  });

  it("rejects cross-origin requests and malformed or duplicate fields", async () => {
    const crossOrigin = await POST(
      request("captchaToken=valid-token", {
        origin: "https://attacker.example",
      }),
    );
    expect(crossOrigin.status).toBe(403);
    expect(mocks.verifyTurnstileToken).not.toHaveBeenCalled();

    const unknownField = await POST(
      request("captchaToken=valid-token&userId=untrusted"),
    );
    expect(unknownField.status).toBe(400);

    const duplicate = await POST(
      request("captchaToken=first&captchaToken=second"),
    );
    expect(duplicate.status).toBe(400);
    expect(mocks.verifyTurnstileToken).not.toHaveBeenCalled();
  });

  it("fails closed when the limiter or CAPTCHA verification rejects", async () => {
    mocks.checkEndpointRateLimit.mockResolvedValueOnce({ allowed: false });
    const limited = await POST(request());
    expect(limited.status).toBe(429);
    expect(mocks.verifyTurnstileToken).not.toHaveBeenCalled();

    mocks.checkEndpointRateLimit.mockRejectedValueOnce(
      new Error("Redis connection detail"),
    );
    const unavailable = await POST(request());
    expect(unavailable.status).toBe(503);

    mocks.verifyTurnstileToken.mockResolvedValueOnce(false);
    const invalidCaptcha = await POST(request());
    expect(invalidCaptcha.status).toBe(400);

    mocks.verifyTurnstileToken.mockRejectedValueOnce(
      new Error("Siteverify response detail"),
    );
    const verifierUnavailable = await POST(request());
    expect(verifierUnavailable.status).toBe(503);
  });

  it("rejects oversized request bodies", async () => {
    const oversized = await POST(
      request("x".repeat(4097), { "content-length": "4097" }),
    );

    expect(oversized.status).toBe(413);
    expect(mocks.checkEndpointRateLimit).not.toHaveBeenCalled();
  });
});
