"use server";

import { redirect } from "next/navigation";
import {
  checkEndpointRateLimit,
  finishPasswordLogin,
  RateLimitUnavailable,
  reservePasswordLogin,
} from "@/lib/auth/rate-limit";
import { getTrustedClientIp } from "@/lib/auth/client-ip";
import {
  loginSchema,
  passwordUpdateSchema,
  readFormFields,
  recoverySchema,
  signupSchema,
} from "@/lib/auth/schemas";
import type { AuthActionResult } from "@/lib/auth/action-result";
import { requireUser } from "@/lib/auth/require-user";
import { safeRedirectPath } from "@/lib/auth/redirects";
import { getAppSiteUrl } from "@/lib/supabase/env";
import { createActionClient } from "@/lib/supabase/server-action";
import { verifyTurnstileToken } from "@/lib/auth/turnstile";

const loginFailure =
  "Email or password is incorrect, or sign-in is temporarily unavailable. Check your details and try again.";
const genericFailure = "We couldn't complete that request. Please try again.";
const registrationResponse =
  "If registration can proceed, you'll receive an email with the next steps.";
const recoveryResponse =
  "If an account can receive a recovery email, it will arrive shortly.";
const invalidInput = "Check the submitted information and try again.";

function isCredentialFailure(error: unknown) {
  if (
    typeof error !== "object" ||
    error === null ||
    !("status" in error)
  ) {
    return false;
  }

  return error.status === 400 || error.status === 401;
}

export async function loginAction(
  formData: FormData,
  nextPath?: string,
): Promise<AuthActionResult> {
  const fields = readFormFields(formData, [
    "email",
    "password",
    "captchaToken",
  ]);
  const parsed = fields ? loginSchema.safeParse(fields) : null;
  if (!parsed || !parsed.success) {
    return { ok: false, error: invalidInput };
  }

  let ip: string;
  let reservation: Awaited<ReturnType<typeof reservePasswordLogin>>;
  try {
    ip = await getTrustedClientIp();
    reservation = await reservePasswordLogin(parsed.data.email, ip);
  } catch {
    return { ok: false, error: loginFailure };
  }

  if (!reservation.allowed) {
    return { ok: false, error: loginFailure };
  }

  let outcome: "failed" | "success" | "neutral" = "neutral";
  let authenticated = false;
  let supabase: Awaited<ReturnType<typeof createActionClient>> | undefined;

  try {
    supabase = await createActionClient();
    const { data, error } = await supabase.auth.signInWithPassword({
      email: parsed.data.email,
      password: parsed.data.password,
      options: { captchaToken: parsed.data.captchaToken },
    });

    if (error) {
      outcome = isCredentialFailure(error) ? "failed" : "neutral";
    } else if (data.user) {
      const {
        data: { user },
        error: identityError,
      } = await supabase.auth.getUser();

      if (
        !identityError &&
        user &&
        user.id === data.user.id &&
        user.email_confirmed_at
      ) {
        outcome = "success";
        authenticated = true;
      } else {
        outcome = data.user.email_confirmed_at ? "neutral" : "failed";
        await supabase.auth.signOut({ scope: "local" });
      }
    } else {
      outcome = "failed";
    }
  } catch {
    outcome = "neutral";
    if (supabase) {
      try {
        await supabase.auth.signOut({ scope: "local" });
      } catch {
        outcome = "neutral";
      }
    }
  }

  try {
    await finishPasswordLogin(
      parsed.data.email,
      ip,
      reservation.reservationId,
      outcome,
    );
  } catch {
    if (authenticated && supabase) {
      try {
        await supabase.auth.signOut({ scope: "local" });
      } catch {
        return { ok: false, error: loginFailure };
      }
    }
    return { ok: false, error: loginFailure };
  }

  if (!authenticated) {
    return { ok: false, error: loginFailure };
  }

  return {
    ok: true,
    redirectTo: safeRedirectPath(
      nextPath,
      ["/account", "/dashboard"],
      "/dashboard",
    ),
  };
}

export async function signupAction(
  formData: FormData,
): Promise<AuthActionResult> {
  const fields = readFormFields(formData, [
    "email",
    "password",
    "confirmPassword",
    "captchaToken",
  ]);
  const parsed = fields ? signupSchema.safeParse(fields) : null;
  if (!parsed || !parsed.success) {
    return { ok: false, error: invalidInput };
  }

  try {
    const ip = await getTrustedClientIp();
    const limited = await checkEndpointRateLimit(
      "signup",
      parsed.data.email,
      ip,
    );
    if (!limited.allowed) {
      return { ok: true, message: registrationResponse };
    }

    const callback = new URL("/auth/confirm", getAppSiteUrl());
    callback.searchParams.set("next", "/dashboard");
    const supabase = await createActionClient();
    const { data } = await supabase.auth.signUp({
      email: parsed.data.email,
      password: parsed.data.password,
      options: {
        emailRedirectTo: callback.toString(),
        captchaToken: parsed.data.captchaToken,
      },
    });

    if (data.session) {
      await supabase.auth.signOut({ scope: "local" });
    }
  } catch {
    return { ok: true, message: registrationResponse };
  }

  return { ok: true, message: registrationResponse };
}

export async function recoveryAction(
  formData: FormData,
): Promise<AuthActionResult> {
  const fields = readFormFields(formData, ["email", "captchaToken"]);
  const parsed = fields ? recoverySchema.safeParse(fields) : null;
  if (!parsed || !parsed.success) {
    return { ok: false, error: invalidInput };
  }

  try {
    const ip = await getTrustedClientIp();
    const limited = await checkEndpointRateLimit(
      "recovery",
      parsed.data.email,
      ip,
    );
    if (!limited.allowed) {
      return { ok: true, message: recoveryResponse };
    }

    const callback = new URL("/auth/confirm", getAppSiteUrl());
    callback.searchParams.set("next", "/reset-password");
    const supabase = await createActionClient();
    await supabase.auth.resetPasswordForEmail(parsed.data.email, {
      redirectTo: callback.toString(),
      captchaToken: parsed.data.captchaToken,
    });
  } catch {
    return { ok: true, message: recoveryResponse };
  }

  return { ok: true, message: recoveryResponse };
}

export async function passwordUpdateAction(
  formData: FormData,
): Promise<AuthActionResult> {
  const fields = readFormFields(formData, [
    "password",
    "confirmPassword",
    "captchaToken",
  ]);
  const parsed = fields ? passwordUpdateSchema.safeParse(fields) : null;
  if (!parsed || !parsed.success) {
    return { ok: false, error: invalidInput };
  }

  const user = await requireUser("/reset-password");
  try {
    const ip = await getTrustedClientIp();
    const limited = await checkEndpointRateLimit(
      "password-update",
      user.id,
      ip,
    );
    if (!limited.allowed) {
      return { ok: false, error: genericFailure };
    }
  } catch (error) {
    if (error instanceof RateLimitUnavailable) {
      return { ok: false, error: genericFailure };
    }
    return { ok: false, error: genericFailure };
  }

  if (!(await verifyTurnstileToken(parsed.data.captchaToken))) {
    return { ok: false, error: genericFailure };
  }

  try {
    const supabase = await createActionClient();
    const { error } = await supabase.auth.updateUser({
      password: parsed.data.password,
    });
    if (error) {
      return { ok: false, error: genericFailure };
    }
  } catch {
    return { ok: false, error: genericFailure };
  }

  return { ok: true, redirectTo: "/account" };
}

export async function signOutAction() {
  let signOutFailed = false;
  try {
    const supabase = await createActionClient();
    const { error } = await supabase.auth.signOut({ scope: "local" });
    signOutFailed = Boolean(error);
  } catch {
    signOutFailed = true;
  }

  if (signOutFailed) {
    redirect("/login?error=logout");
  }

  redirect("/login");
}
