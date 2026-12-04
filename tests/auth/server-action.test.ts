import { beforeEach, describe, expect, it, vi } from "vitest";

const { cookieStoreMock, createServerClientMock } = vi.hoisted(() => ({
  cookieStoreMock: {
    getAll: vi.fn(),
    set: vi.fn(),
  },
  createServerClientMock: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => cookieStoreMock),
}));
vi.mock("@supabase/ssr", () => ({
  createServerClient: createServerClientMock,
}));
vi.mock("@/lib/supabase/env", () => ({
  getSupabasePublicConfig: () => ({
    url: "https://supabase.example.test",
    publishableKey: "test-publishable-key",
  }),
}));

import { createActionClient } from "@/lib/supabase/server-action";

describe("server-action cookie adapter", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    cookieStoreMock.getAll.mockReturnValue([
      {
        name: "sb-project-auth-token-code-verifier",
        value: "pkce-verifier",
      },
    ]);
    createServerClientMock.mockReturnValue({});
  });

  it("makes the PKCE verifier available to code exchange and persists refreshed cookies", async () => {
    await createActionClient();

    const cookieAdapter = createServerClientMock.mock.calls[0][2].cookies;
    expect(cookieAdapter.getAll()).toContainEqual({
      name: "sb-project-auth-token-code-verifier",
      value: "pkce-verifier",
    });

    cookieAdapter.setAll([
      {
        name: "sb-project-auth-token",
        value: "refreshed-session",
        options: { path: "/", httpOnly: true },
      },
    ]);

    expect(cookieStoreMock.set).toHaveBeenCalledWith(
      "sb-project-auth-token",
      "refreshed-session",
      { path: "/", httpOnly: true },
    );
  });
});
