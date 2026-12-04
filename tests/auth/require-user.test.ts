import { beforeEach, describe, expect, it, vi } from "vitest";

const { createClientMock, redirectMock } = vi.hoisted(() => ({
  createClientMock: vi.fn(),
  redirectMock: vi.fn((path: string) => {
    throw new Error(`redirect:${path}`);
  }),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: createClientMock,
}));

vi.mock("server-only", () => ({}));

vi.mock("next/navigation", () => ({
  redirect: redirectMock,
}));

import { requireUser } from "@/lib/auth/require-user";

describe("requireUser", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("rejects anonymous access", async () => {
    createClientMock.mockResolvedValue({
      auth: {
        getClaims: vi.fn().mockResolvedValue({ data: { claims: null }, error: null }),
        getUser: vi.fn(),
      },
    });

    await expect(requireUser()).rejects.toThrow("redirect:/login?next=%2Faccount");
  });

  it("preserves the protected dashboard destination when redirecting anonymous users", async () => {
    createClientMock.mockResolvedValue({
      auth: {
        getClaims: vi.fn().mockResolvedValue({ data: { claims: null }, error: null }),
        getUser: vi.fn(),
      },
    });

    await expect(requireUser("/dashboard")).rejects.toThrow(
      "redirect:/login?next=%2Fdashboard",
    );
  });

  it("returns an identity verified by claims and Auth", async () => {
    createClientMock.mockResolvedValue({
      auth: {
        getClaims: vi.fn().mockResolvedValue({
          data: { claims: { sub: "verified-user-id" } },
          error: null,
        }),
        getUser: vi.fn().mockResolvedValue({
          data: {
            user: {
              id: "verified-user-id",
              email: "member@example.test",
              email_confirmed_at: "2026-01-01T00:00:00Z",
            },
          },
          error: null,
        }),
      },
    });

    await expect(requireUser()).resolves.toEqual({
      id: "verified-user-id",
      email: "member@example.test",
    });
  });

  it("rejects expired or unverifiable identity", async () => {
    createClientMock.mockResolvedValue({
      auth: {
        getClaims: vi.fn().mockResolvedValue({
          data: { claims: null },
          error: new Error("expired"),
        }),
        getUser: vi.fn(),
      },
    });

    await expect(requireUser()).rejects.toThrow("redirect:/login?next=%2Faccount");
  });

  it("rejects an unverified email or mismatched Auth identity", async () => {
    createClientMock.mockResolvedValue({
      auth: {
        getClaims: vi.fn().mockResolvedValue({
          data: { claims: { sub: "verified-user-id" } },
          error: null,
        }),
        getUser: vi.fn().mockResolvedValue({
          data: {
            user: {
              id: "different-user-id",
              email: "member@example.test",
              email_confirmed_at: null,
            },
          },
          error: null,
        }),
      },
    });

    await expect(requireUser()).rejects.toThrow("redirect:/login?next=%2Faccount");
  });
});
