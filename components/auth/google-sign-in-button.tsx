"use client";

import { useState } from "react";
import { getAppSiteUrl } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/client";

type GoogleSignInButtonProps = {
  disabled?: boolean;
};

const genericFailure =
  "Google sign-in was cancelled or couldn't be completed. Please try again.";

export function GoogleSignInButton({
  disabled = false,
}: GoogleSignInButtonProps) {
  const [pending, setPending] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const hasSiteUrl = Boolean(process.env.NEXT_PUBLIC_SITE_URL);

  async function handleSignIn() {
    setErrorMessage("");
    setPending(true);

    try {
      const callback = new URL("/auth/callback", getAppSiteUrl());
      callback.searchParams.set("next", "/account");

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
        disabled={disabled || pending || !hasSiteUrl}
        aria-busy={pending}
      >
        {pending ? "Connecting to Google…" : "Continue with Google"}
      </button>
    </div>
  );
}
