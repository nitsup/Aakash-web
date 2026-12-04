import type { ReactNode } from "react";
import Link from "next/link";

export default function AuthLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  return (
    <main className="auth-page">
      <section className="auth-card">
        <Link className="auth-wordmark" href="/" aria-label="Aakash Dixit home">
          AAKASH DIXIT
        </Link>
        {children}
      </section>
    </main>
  );
}
