import { AuthForm } from "@/components/auth/auth-form";

export default function ForgotPasswordPage() {
  return (
    <>
      <p className="eyebrow">Account recovery</p>
      <h1 id="auth-title">Reset your password</h1>
      <p className="auth-description">
        Enter your email address to request a password-recovery link.
      </p>
      <AuthForm mode="forgot-password" />
    </>
  );
}
