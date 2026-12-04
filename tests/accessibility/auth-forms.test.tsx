// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/app/actions/auth", () => ({
  loginAction: vi.fn(),
  passwordUpdateAction: vi.fn(),
  recoveryAction: vi.fn(),
  signupAction: vi.fn(),
}));
vi.mock("@marsidev/react-turnstile", () => ({
  Turnstile: () => <div aria-label="Bot protection challenge" />,
}));

import { AuthForm } from "@/components/auth/auth-form";

describe("authentication form accessibility", () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllEnvs();
  });

  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", "test-site-key");
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://site.example.test");
  });

  it("labels the email and password fields and exposes the submit action", () => {
    render(<AuthForm mode="login" />);

    expect(screen.getByLabelText("Email address")).toBeTruthy();
    expect(screen.getByLabelText("Password")).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Sign in" }).hasAttribute("disabled"),
    ).toBe(true);
  });

  it.each(["login", "signup"] as const)(
    "exposes an accessible Google sign-in action on the %s form",
    (mode) => {
      render(<AuthForm mode={mode} />);
      expect(
        screen.getByRole("button", { name: "Continue with Google" }),
      ).toBeTruthy();
    },
  );
});
