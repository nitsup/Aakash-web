import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { createActionClientMock, signOutMock, redirectMock } = vi.hoisted(() => ({
  createActionClientMock: vi.fn(),
  signOutMock: vi.fn(),
  redirectMock: vi.fn((path: string) => {
    throw new Error(`redirect:${path}`);
  }),
}));

vi.mock("@/lib/supabase/server-action", () => ({
  createActionClient: createActionClientMock,
}));

vi.mock("next/navigation", () => ({
  redirect: redirectMock,
}));

import { signOutAction } from "@/app/actions/auth";

describe("signOutAction", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    createActionClientMock.mockResolvedValue({
      auth: { signOut: signOutMock },
    });
    signOutMock.mockResolvedValue({ error: null });
  });

  it("ends only the current session and redirects to a fixed route", async () => {
    await expect(signOutAction()).rejects.toThrow("redirect:/login");
    expect(signOutMock).toHaveBeenCalledWith({ scope: "local" });
  });

  it("reports logout failures through a safe fixed route", async () => {
    signOutMock.mockResolvedValue({ error: new Error("provider detail") });

    await expect(signOutAction()).rejects.toThrow("redirect:/login?error=logout");
  });

  it("reports thrown logout failures through the same safe route", async () => {
    signOutMock.mockRejectedValue(new Error("provider detail"));

    await expect(signOutAction()).rejects.toThrow("redirect:/login?error=logout");
  });

  it("reports client initialization failures without leaking details", async () => {
    createActionClientMock.mockRejectedValue(new Error("internal detail"));

    await expect(signOutAction()).rejects.toThrow("redirect:/login?error=logout");
  });
});
