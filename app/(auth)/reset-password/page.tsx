import { AuthForm } from "@/components/auth/auth-form";
import { requireUser } from "@/lib/auth/require-user";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function ResetPasswordPage() {
  await requireUser("/reset-password");

  return (
    <>
      <p className="eyebrow">Account recovery</p>
      <h1 id="auth-title">Choose a new password</h1>
      <p className="auth-description">
        Your recovery link has been verified. Choose a new password to continue.
      </p>
      <AuthForm mode="reset-password" />
    </>
  );
}
