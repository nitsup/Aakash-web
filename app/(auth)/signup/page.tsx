import { AuthForm } from "@/components/auth/auth-form";

export default function SignupPage() {
  return (
    <>
      <p className="eyebrow">Join the site</p>
      <h1 id="auth-title">Create an account</h1>
      <p className="auth-description">
        Verify your email address to finish creating your account.
      </p>
      <AuthForm mode="signup" />
    </>
  );
}
