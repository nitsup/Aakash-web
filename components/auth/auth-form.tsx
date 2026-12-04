"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { safeRedirectPath } from "@/lib/auth/redirects";
import { getAppSiteUrl, getTurnstileSiteKey } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/client";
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

export function AuthForm({ mode, nextPath, initialMessage }: AuthFormProps) {
  const [pending, setPending] = useState(false);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [captchaResetKey, setCaptchaResetKey] = useState(0);
  const [message, setMessage] = useState(initialMessage ?? "");
  const [errorMessage, setErrorMessage] = useState("");

  const hasCaptchaKey = Boolean(getTurnstileSiteKey());
  const hasSiteUrl = Boolean(process.env.NEXT_PUBLIC_SITE_URL);
  const needsEmail = mode !== "reset-password";
  const needsPassword = mode === "login" || mode === "signup";
  const needsConfirmation = mode === "signup" || mode === "reset-password";
  const needsCaptcha = mode !== "reset-password";
  const needsSiteUrl = mode === "signup" || mode === "forgot-password";
  const submitDisabled =
    pending ||
    (needsCaptcha && (!captchaToken || !hasCaptchaKey)) ||
    (needsSiteUrl && !hasSiteUrl);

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
    const email = String(formData.get("email") ?? "").trim().toLowerCase();
    const password = String(formData.get("password") ?? "");
    const confirmation = String(formData.get("confirmPassword") ?? "");

    if (needsConfirmation && password !== confirmation) {
      setErrorMessage("The passwords do not match.");
      return;
    }

    setPending(true);
    try {
      const supabase = createClient();

      if (mode === "login") {
        const { data, error } = await supabase.auth.signInWithPassword({
          email,
          password,
          options: { captchaToken: captchaToken ?? undefined },
        });

        if (error || !data.user?.email_confirmed_at) {
          if (data.user) {
            await supabase.auth.signOut({ scope: "local" });
          }
          setErrorMessage("Email or password is incorrect.");
          return;
        }

        const destination = safeRedirectPath(nextPath, ["/account"], "/account");
        window.location.assign(destination);
        return;
      }

      if (mode === "signup") {
        const callback = new URL("/auth/confirm", getAppSiteUrl());
        callback.searchParams.set("next", "/account");
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: callback.toString(),
            captchaToken: captchaToken ?? undefined,
          },
        });

        if (error) {
          setMessage(registrationResponse);
          return;
        }

        if (data.session) {
          const { error: signOutError } = await supabase.auth.signOut({
            scope: "local",
          });
          if (signOutError) {
            setMessage(registrationResponse);
            return;
          }
        }

        setMessage(registrationResponse);
        form.reset();
        return;
      }

      if (mode === "forgot-password") {
        const callback = new URL("/auth/confirm", getAppSiteUrl());
        callback.searchParams.set("next", "/reset-password");
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: callback.toString(),
          captchaToken: captchaToken ?? undefined,
        });

        if (error) {
          setMessage(recoveryResponse);
          return;
        }

        setMessage(recoveryResponse);
        form.reset();
        return;
      }

      const { error } = await supabase.auth.updateUser({ password });

      if (error) {
        setErrorMessage(genericFailure);
        return;
      }

      window.location.assign("/account");
    } catch (error) {
      if (!(error instanceof Error) || error.name !== "AuthRetryableFetchError") {
        throw error;
      }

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
      {needsSiteUrl && !hasSiteUrl && (
        <p className="auth-error" role="alert">
          Authentication is not configured for this site.
        </p>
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
          <GoogleSignInButton disabled={pending} />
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
