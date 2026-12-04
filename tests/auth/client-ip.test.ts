import { beforeEach, describe, expect, it, vi } from "vitest";

const { headersMock } = vi.hoisted(() => ({
  headersMock: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({
  headers: headersMock,
}));

import {
  getTrustedClientIp,
  TrustedClientIpUnavailable,
} from "@/lib/auth/client-ip";

describe("trusted client IP extraction", () => {
  beforeEach(() => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("VERCEL", "1");
    headersMock.mockResolvedValue(new Headers());
  });

  it("accepts a single Vercel-forwarded IP address", async () => {
    headersMock.mockResolvedValue(
      new Headers({ "x-forwarded-for": "203.0.113.12" }),
    );

    await expect(getTrustedClientIp()).resolves.toBe("203.0.113.12");
  });

  it("rejects missing, malformed, or chained forwarded headers", async () => {
    for (const value of [
      null,
      "not-an-ip",
      "203.0.113.12, 198.51.100.4",
    ]) {
      headersMock.mockResolvedValue(
        new Headers(value ? { "x-forwarded-for": value } : {}),
      );
      await expect(getTrustedClientIp()).rejects.toBeInstanceOf(
        TrustedClientIpUnavailable,
      );
    }
  });

  it("does not trust forwarded headers on non-Vercel production hosts", async () => {
    vi.stubEnv("VERCEL", "");
    headersMock.mockResolvedValue(
      new Headers({ "x-forwarded-for": "203.0.113.12" }),
    );

    await expect(getTrustedClientIp()).rejects.toBeInstanceOf(
      TrustedClientIpUnavailable,
    );
  });

  it("uses a fixed local address outside production", async () => {
    vi.stubEnv("NODE_ENV", "test");
    headersMock.mockResolvedValue(
      new Headers({ "x-forwarded-for": "198.51.100.8" }),
    );

    await expect(getTrustedClientIp()).resolves.toBe("127.0.0.1");
  });
});
