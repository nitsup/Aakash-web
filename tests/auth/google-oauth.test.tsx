// @vitest-environment jsdom

import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { createClientMock, signInWithOAuthMock } = vi.hoisted(() => ({
  createClientMock: vi.fn(),
  signInWithOAuthMock: vi.fn(),
}));

vi.mock("@/lib/supabase/client", () => ({
  createClient: createClientMock,
}));

import { GoogleSignInButton } from "@/components/auth/google-sign-in-button";

describe("Google sign-in", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://site.example.test");
    createClientMock.mockReturnValue({
      auth: { signInWithOAuth: signInWithOAuthMock },
    });
    signInWithOAuthMock.mockResolvedValue({
      data: { provider: "google", url: "https://provider.example.test" },
      error: null,
    });
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllEnvs();
    vi.clearAllMocks();
  });

  it("starts Google OAuth with a fixed internal callback destination", async () => {
    render(<GoogleSignInButton />);

    fireEvent.click(screen.getByRole("button", { name: "Continue with Google" }));

    await waitFor(() => {
      expect(signInWithOAuthMock).toHaveBeenCalledWith({
        provider: "google",
        options: {
          redirectTo:
            "https://site.example.test/auth/callback?next=%2Faccount",
        },
      });
    });
  });

  it("shows a generic message when Supabase rejects initiation", async () => {
    signInWithOAuthMock.mockResolvedValue({
      data: { provider: "google", url: null },
      error: new Error("provider configuration detail"),
    });
    render(<GoogleSignInButton />);

    fireEvent.click(screen.getByRole("button", { name: "Continue with Google" }));

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain(
      "Google sign-in was cancelled or couldn't be completed. Please try again.",
    );
    expect(alert.textContent).not.toContain("provider configuration detail");
  });

  it("shows a generic message when client initialization throws", async () => {
    createClientMock.mockImplementation(() => {
      throw new Error("configuration detail");
    });
    render(<GoogleSignInButton />);

    fireEvent.click(screen.getByRole("button", { name: "Continue with Google" }));

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain(
      "Google sign-in was cancelled or couldn't be completed. Please try again.",
    );
    expect(alert.textContent).not.toContain("configuration detail");
  });

  it("shows a generic message when Supabase initiation throws", async () => {
    signInWithOAuthMock.mockRejectedValue(new Error("provider response detail"));
    render(<GoogleSignInButton />);

    fireEvent.click(screen.getByRole("button", { name: "Continue with Google" }));

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain(
      "Google sign-in was cancelled or couldn't be completed. Please try again.",
    );
    expect(alert.textContent).not.toContain("provider response detail");
  });
});
