import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const { createServerClientMock, getClaimsMock } = vi.hoisted(() => ({
  createServerClientMock: vi.fn(),
  getClaimsMock: vi.fn(),
}));

vi.mock("@/lib/supabase/env", () => ({
  getSupabasePublicConfig: () => ({
    url: "https://supabase.example.test",
    publishableKey: "test-publishable-key",
  }),
}));

vi.mock("@supabase/ssr", () => ({
  createServerClient: createServerClientMock,
}));

import { proxy } from "@/proxy";

describe("session proxy", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("refreshes cookies before the protected route and carries cache headers", async () => {
    createServerClientMock.mockImplementation((_url, _key, options) => ({
      auth: {
        getClaims: getClaimsMock.mockImplementation(async () => {
          options.cookies.setAll(
            [
              {
                name: "sb-project-auth-token",
                value: "refreshed-session",
                options: { path: "/", httpOnly: true },
              },
            ],
            {
              "cache-control": "private, no-store",
              expires: "0",
              pragma: "no-cache",
            },
          );
          return { data: { claims: { sub: "verified-user" } }, error: null };
        }),
      },
    }));

    const request = new NextRequest("https://site.example.test/account");
    const response = await proxy(request);

    expect(getClaimsMock).toHaveBeenCalledOnce();
    expect(response.cookies.get("sb-project-auth-token")?.value).toBe(
      "refreshed-session",
    );
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(response.headers.get("pragma")).toBe("no-cache");
  });
});
