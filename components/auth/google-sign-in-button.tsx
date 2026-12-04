"use client";

import { useState } from "react";
import { getAppSiteUrl } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/client";

type GoogleSignInButtonProps = {
  disabled?: boolean;
  captchaToken: string | null;
  onAttemptComplete: () => void;
};

const genericFailure =
  "Google sign-in was cancelled or couldn't be completed. Please try again.";

export function GoogleSignInButton({
  disabled = false,
  captchaToken,
  onAttemptComplete,
}: GoogleSignInButtonProps) {
  const [pending, setPending] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const hasSiteUrl = Boolean(process.env.NEXT_PUBLIC_SITE_URL);

  async function handleSignIn() {
    setErrorMessage("");
    if (!captchaToken) {
      setErrorMessage("Complete the bot-protection check before continuing.");
      return;
    }

    setPending(true);

    try {
      const preflight = await fetch("/auth/google/preflight", {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: new URLSearchParams({ captchaToken }),
        cache: "no-store",
      });

      if (!preflight.ok) {
        setErrorMessage(genericFailure);
        return;
      }

      const callback = new URL("/auth/callback", getAppSiteUrl());
      callback.searchParams.set("next", "/dashboard");

      const { error } = await createClient().auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: callback.toString() },
      });

      if (error) {
        setErrorMessage(genericFailure);
      }
    } catch {
      setErrorMessage(genericFailure);
    } finally {
      setPending(false);
      onAttemptComplete();
    }
  }

  return (
    <div className="oauth-control">
      {!hasSiteUrl && (
        <p className="auth-error" role="alert">
          Authentication is not configured for this site.
        </p>
      )}
      {errorMessage && (
        <p className="auth-error" role="alert">
          {errorMessage}
        </p>
      )}
      <button
        className="oauth-button"
        type="button"
        onClick={handleSignIn}
        disabled={disabled || pending || !hasSiteUrl || !captchaToken}
        aria-busy={pending}
      >
        {pending ? "Connecting to Google…" : "Continue with Google"}
      </button>
    </div>
  );
}
