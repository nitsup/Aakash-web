import "server-only";

import { redirect } from "next/navigation";
import type { AuthDestination } from "./redirects";
import { createClient } from "@/lib/supabase/server";

export async function requireUser(destination: AuthDestination = "/account") {
  const supabase = await createClient();
  const { data: claimsData, error: claimsError } =
    await supabase.auth.getClaims();
  const subject = claimsData?.claims?.sub;

  if (claimsError || typeof subject !== "string" || subject.length === 0) {
    redirect(`/login?next=${encodeURIComponent(destination)}`);
  }

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (
    userError ||
    !user ||
    user.id !== subject ||
    !user.email ||
    !user.email_confirmed_at
  ) {
    redirect(`/login?next=${encodeURIComponent(destination)}`);
  }

  return { id: user.id, email: user.email };
}
