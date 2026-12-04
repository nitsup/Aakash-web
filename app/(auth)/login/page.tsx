import { AuthForm } from "@/components/auth/auth-form";
import { safeRedirectPath } from "@/lib/auth/redirects";

type LoginPageProps = {
  searchParams: Promise<{
    next?: string | string[];
    error?: string | string[];
  }>;
};

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const nextValue = Array.isArray(params.next) ? undefined : params.next;
  const errorValue = Array.isArray(params.error) ? undefined : params.error;
  const nextPath = safeRedirectPath(
    nextValue,
    ["/account", "/dashboard"],
    "/dashboard",
  );
  const initialMessage =
    errorValue === "logout"
      ? "We couldn't complete sign out. Please try again."
      : errorValue === "oauth"
        ? "Google sign-in was cancelled or couldn't be completed. Please try again."
        : errorValue === "callback" || errorValue === "verification"
        ? "That sign-in link is invalid or has expired. Request a new one."
        : undefined;

  return (
    <>
      <p className="eyebrow">Welcome back</p>
      <h1 id="auth-title">Sign in</h1>
      <p className="auth-description">
        Sign in with your verified email address.
      </p>
      <AuthForm
        mode="login"
        nextPath={nextPath}
        initialMessage={initialMessage}
      />
    </>
  );
}
