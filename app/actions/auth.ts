"use server";

import { redirect } from "next/navigation";
import { createActionClient } from "@/lib/supabase/server-action";

export async function signOutAction() {
  const supabase = await createActionClient();
  const { error } = await supabase.auth.signOut({ scope: "local" });

  if (error) {
    redirect("/login?error=logout");
  }

  redirect("/login");
}
