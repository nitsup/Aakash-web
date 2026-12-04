"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import {
  loginAction,
  passwordUpdateAction,
  recoveryAction,
  signupAction,
} from "@/app/actions/auth";
import type { AuthActionResult } from "@/lib/auth/action-result";
import { getTurnstileSiteKey } from "@/lib/supabase/env";
import { GoogleSignInButton } from "./google-sign-in-button";
import { TurnstileField } from "./turnstile-field";

type AuthMode = "login" | "signup" | "forgot-password" | "reset-password";

type AuthFormProps = {
  mode: AuthMode;
  nextPath?: string;
  initialMessage?: string;
};

const genericFailure = "We couldn't complete that request. Please try again.";
const registrationResponse =
  "If registration can proceed, you'll receive an email with the next steps.";
const recoveryResponse =
  "If an account can receive a recovery email, it will arrive shortly.";

function showActionResult(
  result: AuthActionResult,
  setErrorMessage: (value: string) => void,
  setMessage: (value: string) => void,
): result is Extract<AuthActionResult, { ok: true }> {
  if (!result.ok) {
    setErrorMessage(result.error);
    return false;
  }

  if (result.message) {
    setMessage(result.message);
  }
  return true;
}

export function AuthForm({ mode, nextPath, initialMessage }: AuthFormProps) {
  const [pending, setPending] = useState(false);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [captchaResetKey, setCaptchaResetKey] = useState(0);
  const [message, setMessage] = useState(initialMessage ?? "");
  const [errorMessage, setErrorMessage] = useState("");

  const hasCaptchaKey = Boolean(getTurnstileSiteKey());
  const needsEmail = mode !== "reset-password";
  const needsPassword = mode === "login" || mode === "signup";
  const needsConfirmation = mode === "signup" || mode === "reset-password";
  const needsCaptcha = true;
  const needsSiteUrl = mode !== "login";
  const submitDisabled =
    pending ||
    (needsCaptcha && (!captchaToken || !hasCaptchaKey)) ||
    (needsSiteUrl && !process.env.NEXT_PUBLIC_SITE_URL);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");
    setMessage("");

    if (needsCaptcha && !captchaToken) {
      setErrorMessage("Complete the bot-protection check before continuing.");
      return;
    }

    const formData = new FormData(event.currentTarget);
    const form = event.currentTarget;
    const password = String(formData.get("password") ?? "");
    const confirmation = String(formData.get("confirmPassword") ?? "");

    if (needsConfirmation && password !== confirmation) {
      setErrorMessage("The passwords do not match.");
      return;
    }

    formData.set("captchaToken", captchaToken ?? "");

    setPending(true);
    try {
      if (mode === "login") {
        const result = await loginAction(formData, nextPath);
        if (!showActionResult(result, setErrorMessage, setMessage)) {
          return;
        }

        window.location.assign(result.redirectTo ?? "/account");
        return;
      }

      if (mode === "signup") {
        const result = await signupAction(formData);
        if (!showActionResult(result, setErrorMessage, setMessage)) {
          return;
        }

        form.reset();
        return;
      }

      if (mode === "forgot-password") {
        const result = await recoveryAction(formData);
        if (!showActionResult(result, setErrorMessage, setMessage)) {
          return;
        }

        form.reset();
        return;
      }

      const result = await passwordUpdateAction(formData);
      if (!showActionResult(result, setErrorMessage, setMessage)) {
        return;
      }

      window.location.assign(result.redirectTo ?? "/account");
    } catch {
      if (mode === "signup") {
        setMessage(registrationResponse);
      } else if (mode === "forgot-password") {
        setMessage(recoveryResponse);
      } else {
        setErrorMessage(genericFailure);
      }
    } finally {
      setPending(false);
      setCaptchaToken(null);
      setCaptchaResetKey((current) => current + 1);
    }
  }

  const submitLabel = {
    login: "Sign in",
    signup: "Create account",
    "forgot-password": "Send recovery email",
    "reset-password": "Update password",
  }[mode];

  return (
    <form className="auth-form" onSubmit={handleSubmit} aria-busy={pending}>
      {needsEmail && (
        <div className="auth-field">
          <label htmlFor={`${mode}-email`}>Email address</label>
          <input
            id={`${mode}-email`}
            name="email"
            type="email"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            required
            disabled={pending}
          />
        </div>
      )}

      {needsPassword && (
        <div className="auth-field">
          <label htmlFor={`${mode}-password`}>Password</label>
          <input
            id={`${mode}-password`}
            name="password"
            type="password"
            autoComplete={
              mode === "login" ? "current-password" : "new-password"
            }
            required
            minLength={mode === "signup" ? 12 : undefined}
            disabled={pending}
          />
          {mode === "signup" && (
            <span className="auth-hint">Use at least 12 characters.</span>
          )}
        </div>
      )}

      {mode === "reset-password" && (
        <div className="auth-field">
          <label htmlFor="reset-password">New password</label>
          <input
            id="reset-password"
            name="password"
            type="password"
            autoComplete="new-password"
            minLength={12}
            required
            disabled={pending}
          />
          <span className="auth-hint">Use at least 12 characters.</span>
        </div>
      )}

      {needsConfirmation && (
        <div className="auth-field">
          <label htmlFor={`${mode}-confirm-password`}>Confirm password</label>
          <input
            id={`${mode}-confirm-password`}
            name="confirmPassword"
            type="password"
            autoComplete="new-password"
            minLength={mode === "signup" || mode === "reset-password" ? 12 : undefined}
            required
            disabled={pending}
          />
        </div>
      )}

      {needsCaptcha && (
        <TurnstileField
          onToken={setCaptchaToken}
          resetKey={captchaResetKey}
        />
      )}
      {needsSiteUrl && !process.env.NEXT_PUBLIC_SITE_URL && (
        <p className="auth-error" role="alert">
          Authentication is not configured for this site.
        </p>
      )}
      {needsCaptcha && (
        <input
          type="hidden"
          name="captchaToken"
          value={captchaToken ?? ""}
        />
      )}

      {errorMessage && (
        <p className="auth-error" role="alert">
          {errorMessage}
        </p>
      )}
      {message && (
        <p className="auth-status" role="status" aria-live="polite">
          {message}
        </p>
      )}

      <button className="auth-submit" type="submit" disabled={submitDisabled}>
        {pending ? "Please wait…" : submitLabel}
      </button>

      {(mode === "login" || mode === "signup") && (
        <>
          <div className="auth-divider" aria-hidden="true">
            <span>or</span>
          </div>
          <GoogleSignInButton
            disabled={pending}
            captchaToken={captchaToken}
            onAttemptComplete={() => {
              setCaptchaToken(null);
              setCaptchaResetKey((current) => current + 1);
            }}
          />
        </>
      )}

      <nav className="auth-links" aria-label="Account options">
        {mode === "login" && (
          <>
            <Link href="/signup">Create an account</Link>
            <Link href="/forgot-password">Forgot your password?</Link>
          </>
        )}
        {mode === "signup" && <Link href="/login">Already registered? Sign in</Link>}
        {mode === "forgot-password" && <Link href="/login">Return to sign in</Link>}
        {mode === "reset-password" && <Link href="/login">Return to sign in</Link>}
      </nav>
    </form>
  );
}
