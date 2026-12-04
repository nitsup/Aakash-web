import type { ReactNode } from "react";
import { requireUser } from "@/lib/auth/require-user";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function ProtectedLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  await requireUser();
  return children;
}
