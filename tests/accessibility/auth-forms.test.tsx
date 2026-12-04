// @vitest-environment jsdom

import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { loginActionMock } = vi.hoisted(() => ({
  loginActionMock: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/app/actions/auth", () => ({
  loginAction: loginActionMock,
  passwordUpdateAction: vi.fn(),
  recoveryAction: vi.fn(),
  signupAction: vi.fn(),
}));
vi.mock("@marsidev/react-turnstile", () => ({
  Turnstile: ({
    onSuccess,
  }: {
    onSuccess: (token: string) => void;
  }) => (
    <button
      type="button"
      aria-label="Complete bot protection"
      onClick={() => onSuccess("valid-captcha-token")}
    />
  ),
}));

import { AuthForm } from "@/components/auth/auth-form";

describe("authentication form accessibility", () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllEnvs();
  });

  beforeEach(() => {
    vi.clearAllMocks();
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

  it("shows a clear generic alert when login fails", async () => {
    loginActionMock.mockResolvedValue({
      ok: false,
      error:
        "Email or password is incorrect, or sign-in is temporarily unavailable. Check your details and try again.",
    });
    render(<AuthForm mode="login" />);

    fireEvent.change(screen.getByLabelText("Email address"), {
      target: { value: "person@example.test" },
    });
    fireEvent.change(screen.getByLabelText("Password"), {
      target: { value: "incorrect-password" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Complete bot protection" }));
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));

    await waitFor(() => {
      expect(screen.getByRole("alert").textContent).toContain(
        "Check your details and try again.",
      );
    });
  });
});
