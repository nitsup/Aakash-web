// @vitest-environment jsdom

import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@marsidev/react-turnstile", () => ({
  Turnstile: () => <div aria-label="Bot protection challenge" />,
}));

import { AuthForm } from "@/components/auth/auth-form";

describe("authentication form accessibility", () => {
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
});
