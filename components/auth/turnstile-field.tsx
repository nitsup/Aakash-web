"use client";

import { Turnstile } from "@marsidev/react-turnstile";
import { getTurnstileSiteKey } from "@/lib/supabase/env";

type TurnstileFieldProps = {
  onToken: (token: string | null) => void;
  resetKey: number;
};

export function TurnstileField({ onToken, resetKey }: TurnstileFieldProps) {
  const siteKey = getTurnstileSiteKey();

  if (!siteKey) {
    return (
      <p className="auth-error" role="alert">
        Turnstile is not configured. Authentication is temporarily unavailable.
      </p>
    );
  }

  return (
    <div className="turnstile-field" aria-label="Bot protection">
      <Turnstile
        key={resetKey}
        siteKey={siteKey}
        onSuccess={(token) => onToken(token)}
        onExpire={() => onToken(null)}
        onError={() => onToken(null)}
      />
    </div>
  );
}
