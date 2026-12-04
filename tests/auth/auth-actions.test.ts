import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  createActionClient: vi.fn(),
  getTrustedClientIp: vi.fn(),
  reservePasswordLogin: vi.fn(),
  finishPasswordLogin: vi.fn(),
  checkEndpointRateLimit: vi.fn(),
  requireUser: vi.fn(),
  verifyTurnstileToken: vi.fn(),
  signInWithPassword: vi.fn(),
  getUser: vi.fn(),
  signUp: vi.fn(),
  resetPasswordForEmail: vi.fn(),
  updateUser: vi.fn(),
  signOut: vi.fn(),
  redirect: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  redirect: mocks.redirect,
}));
vi.mock("@/lib/supabase/server-action", () => ({
  createActionClient: mocks.createActionClient,
}));
vi.mock("@/lib/auth/client-ip", () => ({
  getTrustedClientIp: mocks.getTrustedClientIp,
}));
vi.mock("@/lib/auth/rate-limit", () => ({
  RateLimitUnavailable: class RateLimitUnavailable extends Error {},
  reservePasswordLogin: mocks.reservePasswordLogin,
  finishPasswordLogin: mocks.finishPasswordLogin,
  checkEndpointRateLimit: mocks.checkEndpointRateLimit,
}));
vi.mock("@/lib/auth/require-user", () => ({
  requireUser: mocks.requireUser,
}));
vi.mock("@/lib/auth/turnstile", () => ({
  verifyTurnstileToken: mocks.verifyTurnstileToken,
}));
vi.mock("@/lib/supabase/env", () => ({
  getAppSiteUrl: () => "https://site.example.test",
}));

import {
  loginAction,
  passwordUpdateAction,
  recoveryAction,
  signupAction,
} from "@/app/actions/auth";

function formData(values: Record<string, string>) {
  const form = new FormData();
  for (const [name, value] of Object.entries(values)) {
    form.set(name, value);
  }
  return form;
}

const loginForm = (email = "person@example.test") =>
  formData({
    email,
    password: "correct horse battery staple",
    captchaToken: "valid-captcha-token",
  });

describe("server-side authentication actions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getTrustedClientIp.mockResolvedValue("203.0.113.12");
    mocks.reservePasswordLogin.mockResolvedValue({
      allowed: true,
      reservationId: "attempt-1",
    });
    mocks.finishPasswordLogin.mockResolvedValue(undefined);
    mocks.checkEndpointRateLimit.mockResolvedValue({ allowed: true });
    mocks.requireUser.mockResolvedValue({
      id: "verified-user-id",
      email: "person@example.test",
    });
    mocks.verifyTurnstileToken.mockResolvedValue(true);
    mocks.signInWithPassword.mockResolvedValue({
      data: {
        user: { id: "verified-user-id", email_confirmed_at: "2026-01-01" },
      },
      error: null,
    });
    mocks.getUser.mockResolvedValue({
      data: {
        user: { id: "verified-user-id", email_confirmed_at: "2026-01-01" },
      },
      error: null,
    });
    mocks.signUp.mockResolvedValue({ data: { session: null }, error: null });
    mocks.resetPasswordForEmail.mockResolvedValue({ error: null });
    mocks.updateUser.mockResolvedValue({ error: null });
    mocks.signOut.mockResolvedValue({ error: null });
    mocks.createActionClient.mockResolvedValue({
      auth: {
        signInWithPassword: mocks.signInWithPassword,
        getUser: mocks.getUser,
        signUp: mocks.signUp,
        resetPasswordForEmail: mocks.resetPasswordForEmail,
        updateUser: mocks.updateUser,
        signOut: mocks.signOut,
      },
    });
  });

  it("rejects malformed email and unexpected fields before calling Supabase", async () => {
    const invalid = await loginAction(loginForm("not-an-email"));
    expect(invalid.ok).toBe(false);
    expect(mocks.signInWithPassword).not.toHaveBeenCalled();
    expect(mocks.reservePasswordLogin).not.toHaveBeenCalled();

    const withUserId = loginForm();
    withUserId.set("userId", "attacker-chosen-id");
    expect((await loginAction(withUserId)).ok).toBe(false);
    expect(mocks.signInWithPassword).not.toHaveBeenCalled();
  });

  it("normalizes plus-addressed email and verifies identity server-side", async () => {
    const result = await loginAction(
      loginForm(" Person+tag@Example.test "),
      "//attacker.example",
    );

    expect(result).toEqual({ ok: true, redirectTo: "/dashboard" });
    expect(mocks.reservePasswordLogin).toHaveBeenCalledWith(
      "person+tag@example.test",
      "203.0.113.12",
    );
    expect(mocks.signInWithPassword).toHaveBeenCalledWith({
      email: "person+tag@example.test",
      password: "correct horse battery staple",
      options: { captchaToken: "valid-captcha-token" },
    });
    expect(mocks.verifyTurnstileToken).not.toHaveBeenCalled();
    expect(mocks.getUser).toHaveBeenCalledTimes(1);
    expect(mocks.finishPasswordLogin).toHaveBeenCalledWith(
      "person+tag@example.test",
      "203.0.113.12",
      "attempt-1",
      "success",
    );
  });

  it("counts failed credentials and returns a generic login error", async () => {
    mocks.signInWithPassword.mockResolvedValue({
      data: { user: null },
      error: { status: 400, message: "provider detail" },
    });

    const result = await loginAction(loginForm());

    expect(result).toEqual({
      ok: false,
      error:
        "Email or password is incorrect, or sign-in is temporarily unavailable. Check your details and try again.",
    });
    expect(JSON.stringify(result)).not.toContain("provider detail");
    expect(mocks.finishPasswordLogin).toHaveBeenCalledWith(
      "person@example.test",
      "203.0.113.12",
      "attempt-1",
      "failed",
    );
  });

  it("does not call Supabase when rate limiting is unavailable or denies login", async () => {
    mocks.reservePasswordLogin.mockRejectedValue(new Error("Redis unavailable"));
    expect((await loginAction(loginForm())).ok).toBe(false);
    expect(mocks.signInWithPassword).not.toHaveBeenCalled();

    mocks.reservePasswordLogin.mockResolvedValue({
      allowed: false,
      reservationId: "blocked",
    });
    expect((await loginAction(loginForm())).ok).toBe(false);
    expect(mocks.signInWithPassword).not.toHaveBeenCalled();
  });

  it("signs out if the verified identity does not match the login response", async () => {
    mocks.getUser.mockResolvedValue({
      data: {
        user: { id: "different-user-id", email_confirmed_at: "2026-01-01" },
      },
      error: null,
    });

    const result = await loginAction(loginForm());

    expect(result.ok).toBe(false);
    expect(mocks.signOut).toHaveBeenCalledWith({ scope: "local" });
    expect(mocks.finishPasswordLogin).toHaveBeenCalledWith(
      "person@example.test",
      "203.0.113.12",
      "attempt-1",
      "neutral",
    );
  });

  it("fails closed and signs out when the login counter cannot be finalized", async () => {
    mocks.finishPasswordLogin.mockRejectedValue(new Error("Redis unavailable"));

    const result = await loginAction(loginForm());

    expect(result.ok).toBe(false);
    expect(mocks.signOut).toHaveBeenCalledWith({ scope: "local" });
  });

  it("uses generic signup and recovery responses for provider failures", async () => {
    mocks.signUp.mockResolvedValue({
      data: { session: null },
      error: { message: "account already exists" },
    });
    const signup = await signupAction(
      formData({
        email: "person@example.test",
        password: "a-secure-password-123",
        confirmPassword: "a-secure-password-123",
        captchaToken: "valid-captcha-token",
      }),
    );

    mocks.resetPasswordForEmail.mockRejectedValue(
      new Error("account enumeration detail"),
    );
    const recovery = await recoveryAction(
      formData({
        email: "person@example.test",
        captchaToken: "valid-captcha-token",
      }),
    );

    expect(signup).toEqual({
      ok: true,
      message:
        "If registration can proceed, you'll receive an email with the next steps.",
    });
    expect(recovery).toEqual({
      ok: true,
      message: "If an account can receive a recovery email, it will arrive shortly.",
    });
    expect(JSON.stringify([signup, recovery])).not.toContain(
      "account already exists",
    );
    expect(JSON.stringify([signup, recovery])).not.toContain(
      "account enumeration detail",
    );
    expect(mocks.signUp).toHaveBeenCalledWith(
      expect.objectContaining({
        options: expect.objectContaining({
          captchaToken: "valid-captcha-token",
          emailRedirectTo:
            "https://site.example.test/auth/confirm?next=%2Fdashboard",
        }),
      }),
    );
    expect(mocks.resetPasswordForEmail).toHaveBeenCalledWith(
      "person@example.test",
      expect.objectContaining({ captchaToken: "valid-captcha-token" }),
    );
    expect(mocks.checkEndpointRateLimit).toHaveBeenNthCalledWith(
      1,
      "signup",
      "person@example.test",
      "203.0.113.12",
    );
    expect(mocks.checkEndpointRateLimit).toHaveBeenNthCalledWith(
      2,
      "recovery",
      "person@example.test",
      "203.0.113.12",
    );
    expect(mocks.verifyTurnstileToken).not.toHaveBeenCalled();
  });

  it("does not call Supabase when signup or recovery is rate limited", async () => {
    mocks.checkEndpointRateLimit.mockResolvedValue({ allowed: false });

    const signup = await signupAction(
      formData({
        email: "person@example.test",
        password: "a-secure-password-123",
        confirmPassword: "a-secure-password-123",
        captchaToken: "valid-captcha-token",
      }),
    );
    const recovery = await recoveryAction(
      formData({
        email: "person@example.test",
        captchaToken: "valid-captcha-token",
      }),
    );

    expect(signup.ok && signup.message).toBe(
      "If registration can proceed, you'll receive an email with the next steps.",
    );
    expect(recovery.ok && recovery.message).toBe(
      "If an account can receive a recovery email, it will arrive shortly.",
    );
    expect(mocks.signUp).not.toHaveBeenCalled();
    expect(mocks.resetPasswordForEmail).not.toHaveBeenCalled();
  });

  it("requires a verified user and applies limits before updating a password", async () => {
    const unauthorized = new Error("redirect:/login");
    mocks.requireUser.mockRejectedValueOnce(unauthorized);
    const values = formData({
      password: "a-new-secure-password-123",
      confirmPassword: "a-new-secure-password-123",
      captchaToken: "valid-captcha-token",
    });

    await expect(passwordUpdateAction(values)).rejects.toBe(unauthorized);
    expect(mocks.updateUser).not.toHaveBeenCalled();

    const result = await passwordUpdateAction(values);
    expect(result).toEqual({ ok: true, redirectTo: "/account" });
    expect(mocks.requireUser).toHaveBeenCalledWith("/reset-password");
    expect(mocks.checkEndpointRateLimit).toHaveBeenCalledWith(
      "password-update",
      "verified-user-id",
      "203.0.113.12",
    );
    expect(mocks.verifyTurnstileToken).toHaveBeenCalledWith(
      "valid-captcha-token",
    );
    expect(mocks.verifyTurnstileToken).toHaveBeenCalledTimes(1);
    expect(mocks.updateUser).toHaveBeenCalledWith({
      password: "a-new-secure-password-123",
    });
  });

  it("rejects password updates when server-side CAPTCHA verification fails", async () => {
    mocks.verifyTurnstileToken.mockResolvedValue(false);
    const values = formData({
      password: "a-new-secure-password-123",
      confirmPassword: "a-new-secure-password-123",
      captchaToken: "invalid-token",
    });

    const result = await passwordUpdateAction(values);

    expect(result.ok).toBe(false);
    expect(mocks.updateUser).not.toHaveBeenCalled();
  });
});
