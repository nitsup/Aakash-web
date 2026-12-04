import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { fetchMock } = vi.hoisted(() => ({
  fetchMock: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/env", () => ({
  getAppSiteUrl: () => "https://site.example.test",
  getTurnstileSiteKey: () => "public-site-key",
}));

import { verifyTurnstileToken } from "@/lib/auth/turnstile";

describe("server-side Turnstile verification", () => {
  beforeEach(() => {
    vi.stubEnv("TURNSTILE_SECRET_KEY", "server-only-secret");
    vi.stubGlobal("fetch", fetchMock);
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({
        success: true,
        hostname: "site.example.test",
      }),
    });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it("accepts a successful token only for the configured hostname", async () => {
    await expect(verifyTurnstileToken("challenge-token")).resolves.toBe(true);
    const request = fetchMock.mock.calls[0][1];
    expect(String(request.body)).toContain("challenge-token");
    expect(String(request.body)).toContain("server-only-secret");
  });

  it("rejects unsuccessful challenges, host mismatches, and provider failures", async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ success: false }),
    });
    await expect(verifyTurnstileToken("challenge-token")).resolves.toBe(false);

    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        success: true,
        hostname: "attacker.example",
      }),
    });
    await expect(verifyTurnstileToken("challenge-token")).resolves.toBe(false);

    fetchMock.mockRejectedValueOnce(new Error("network detail"));
    await expect(verifyTurnstileToken("challenge-token")).resolves.toBe(false);
  });

  it.each(["invalid-input-response", "timeout-or-duplicate"])(
    "rejects a provider-reported invalid, expired, or reused token (%s)",
    async (errorCode) => {
      fetchMock.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          success: false,
          "error-codes": [errorCode],
        }),
      });

      await expect(
        verifyTurnstileToken("single-use-token"),
      ).resolves.toBe(false);
      expect(fetchMock).toHaveBeenCalledTimes(1);
    },
  );

  it("accepts a single-use token once and rejects its reuse", async () => {
    fetchMock
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          success: true,
          hostname: "site.example.test",
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          success: false,
          "error-codes": ["timeout-or-duplicate"],
        }),
      });

    await expect(
      verifyTurnstileToken("single-use-token"),
    ).resolves.toBe(true);
    await expect(
      verifyTurnstileToken("single-use-token"),
    ).resolves.toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("fails closed when the secret or token is invalid", async () => {
    vi.stubEnv("TURNSTILE_SECRET_KEY", "");
    await expect(verifyTurnstileToken("challenge-token")).resolves.toBe(false);
    await expect(verifyTurnstileToken("")).resolves.toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
