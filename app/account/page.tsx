import { signOutAction } from "@/app/actions/auth";
import { LogoutButton } from "@/components/auth/logout-button";
import { requireUser } from "@/lib/auth/require-user";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function AccountPage() {
  const user = await requireUser();

  return (
    <main className="auth-page">
      <section className="auth-card" aria-labelledby="account-title">
        <p className="eyebrow">Your account</p>
        <h1 id="account-title">Welcome</h1>
        <p className="auth-description">{user.email}</p>
        <form action={signOutAction}>
          <LogoutButton />
        </form>
      </section>
    </main>
  );
}
