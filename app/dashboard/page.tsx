import { signOutAction } from "@/app/actions/auth";
import { LogoutButton } from "@/components/auth/logout-button";
import { requireUser } from "@/lib/auth/require-user";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function DashboardPage() {
  const user = await requireUser("/dashboard");

  return (
    <main className="auth-page">
      <section className="auth-card" aria-labelledby="dashboard-title">
        <p className="eyebrow">Your dashboard</p>
        <h1 id="dashboard-title">Welcome</h1>
        <p className="auth-description">{user.email}</p>
        <form action={signOutAction}>
          <LogoutButton />
        </form>
      </section>
    </main>
  );
}
