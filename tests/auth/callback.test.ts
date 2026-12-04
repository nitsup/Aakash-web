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
      "https://site.example.test/login?error=callback",
    );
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
      "https://site.example.test/account",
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
      "https://site.example.test/login?error=callback",
    );
    expect(response.headers.get("location")).not.toContain("one-time-code");
    expect(response.headers.get("referrer-policy")).toBe("no-referrer");
  });

  it("rejects unsupported token-hash verification types", async () => {
    const response = await confirmGet(
      new NextRequest(
        "https://site.example.test/auth/confirm?token_hash=opaque&type=sms",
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
});
