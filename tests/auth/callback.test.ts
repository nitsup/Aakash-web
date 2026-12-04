import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const { createActionClientMock, exchangeCodeMock, verifyOtpMock } = vi.hoisted(
  () => ({
    createActionClientMock: vi.fn(),
    exchangeCodeMock: vi.fn(),
    verifyOtpMock: vi.fn(),
  }),
);

vi.mock("@/lib/supabase/server-action", () => ({
  createActionClient: createActionClientMock,
}));

import { GET as callbackGet } from "@/app/auth/callback/route";
import { GET as confirmGet } from "@/app/auth/confirm/route";

describe("authentication callbacks", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://site.example.test");
    createActionClientMock.mockResolvedValue({
      auth: {
        exchangeCodeForSession: exchangeCodeMock,
        verifyOtp: verifyOtpMock,
      },
    });
    exchangeCodeMock.mockResolvedValue({ error: null });
    verifyOtpMock.mockResolvedValue({ error: null });
  });

  it("rejects a missing OAuth code without calling Supabase", async () => {
    const response = await callbackGet(
      new NextRequest("https://site.example.test/auth/callback"),
    );

    expect(response.headers.get("location")).toBe(
      "https://site.example.test/login?error=oauth",
    );
    expect(createActionClientMock).not.toHaveBeenCalled();
  });

  it("handles provider cancellation without reflecting provider details", async () => {
    const response = await callbackGet(
      new NextRequest(
        "https://site.example.test/auth/callback?error=access_denied&error_description=Sensitive+provider+detail",
      ),
    );

    expect(response.headers.get("location")).toBe(
      "https://site.example.test/login?error=oauth",
    );
    expect(response.headers.get("location")).not.toContain("Sensitive");
    expect(createActionClientMock).not.toHaveBeenCalled();
  });

  it("exchanges a valid OAuth code and rejects untrusted destinations", async () => {
    const response = await callbackGet(
      new NextRequest(
        "https://site.example.test/auth/callback?code=one-time-code&next=https%3A%2F%2Fattacker.example",
      ),
    );

    expect(exchangeCodeMock).toHaveBeenCalledWith("one-time-code");
    expect(response.headers.get("location")).toBe(
      "https://site.example.test/dashboard",
    );
  });

  it("allows a safe dashboard destination after OAuth code exchange", async () => {
    const response = await callbackGet(
      new NextRequest(
        "https://site.example.test/auth/callback?code=one-time-code&next=%2Fdashboard",
      ),
    );

    expect(exchangeCodeMock).toHaveBeenCalledWith("one-time-code");
    expect(response.headers.get("location")).toBe(
      "https://site.example.test/dashboard",
    );
  });

  it("rejects an invalid PKCE code without exposing it in the redirect", async () => {
    exchangeCodeMock.mockResolvedValue({ error: new Error("invalid code") });

    const response = await callbackGet(
      new NextRequest(
        "https://site.example.test/auth/callback?code=one-time-code",
      ),
    );

    expect(response.headers.get("location")).toBe(
      "https://site.example.test/login?error=oauth",
    );
    expect(response.headers.get("location")).not.toContain("one-time-code");
    expect(response.headers.get("referrer-policy")).toBe("no-referrer");
  });

  it("redirects safely when creating the callback client throws", async () => {
    createActionClientMock.mockRejectedValueOnce(
      new Error("internal callback details"),
    );

    const response = await callbackGet(
      new NextRequest(
        "https://site.example.test/auth/callback?code=one-time-code",
      ),
    );

    expect(response.headers.get("location")).toBe(
      "https://site.example.test/login?error=oauth",
    );
    expect(response.headers.get("location")).not.toContain("internal");
  });

  it("redirects safely when exchanging the callback code throws", async () => {
    exchangeCodeMock.mockRejectedValueOnce(
      new Error("internal exchange details"),
    );

    const response = await callbackGet(
      new NextRequest(
        "https://site.example.test/auth/callback?code=one-time-code",
      ),
    );

    expect(response.headers.get("location")).toBe(
      "https://site.example.test/login?error=oauth",
    );
    expect(response.headers.get("location")).not.toContain("internal");
  });

  it("rejects unsupported token-hash verification types", async () => {
    const response = await confirmGet(
      new NextRequest(
        "https://site.example.test/auth/confirm?token_hash=opaque&type=magiclink",
      ),
    );

    expect(response.headers.get("location")).toBe(
      "https://site.example.test/login?error=verification",
    );
    expect(createActionClientMock).not.toHaveBeenCalled();
  });

  it("verifies recovery token hashes and uses only the reset destination", async () => {
    const response = await confirmGet(
      new NextRequest(
        "https://site.example.test/auth/confirm?token_hash=opaque&type=recovery&next=%2Faccount",
      ),
    );

    expect(verifyOtpMock).toHaveBeenCalledWith({
      token_hash: "opaque",
      type: "recovery",
    });
    expect(response.headers.get("location")).toBe(
      "https://site.example.test/reset-password",
    );
  });

  it("allows verified email confirmation to continue to the dashboard", async () => {
    const response = await confirmGet(
      new NextRequest(
        "https://site.example.test/auth/confirm?token_hash=opaque&type=email&next=%2Fdashboard",
      ),
    );

    expect(verifyOtpMock).toHaveBeenCalledWith({
      token_hash: "opaque",
      type: "email",
    });
    expect(response.headers.get("location")).toBe(
      "https://site.example.test/dashboard",
    );
  });

  it("rejects invalid confirmation tokens without exposing their values", async () => {
    verifyOtpMock.mockResolvedValue({ error: new Error("invalid token") });

    const response = await confirmGet(
      new NextRequest(
        "https://site.example.test/auth/confirm?token_hash=secret-value&type=email",
      ),
    );

    expect(response.headers.get("location")).toBe(
      "https://site.example.test/login?error=verification",
    );
    expect(response.headers.get("location")).not.toContain("secret-value");
  });

  it("handles thrown confirmation verification failures generically", async () => {
    verifyOtpMock.mockRejectedValue(new Error("internal verification detail"));

    const response = await confirmGet(
      new NextRequest(
        "https://site.example.test/auth/confirm?token_hash=secret-value&type=recovery",
      ),
    );

    expect(response.headers.get("location")).toBe(
      "https://site.example.test/login?error=verification",
    );
    expect(response.headers.get("location")).not.toContain("secret-value");
    expect(response.headers.get("location")).not.toContain("internal");
  });
});
