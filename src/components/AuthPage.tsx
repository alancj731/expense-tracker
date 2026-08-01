import { AuthForm } from "@/components/AuthForm";
import { ThemeToggle } from "@/components/ThemeToggle";

export function AuthPage() {
  return (
    <main className="auth-shell">
      <section className="auth-card" aria-label="Sign in">
        <header className="auth-head">
          <span className="brand-lockup">
            <span className="brand-mark" aria-hidden="true" />
            Medical Expense
          </span>
          <ThemeToggle />
        </header>
        <hr className="rule" />

        <div className="auth-body">
          <div>
            <h1>Sign in</h1>
            <p className="auth-copy">Sign in to view your ledger.</p>
          </div>
          <AuthForm />
        </div>

        <hr className="rule" />
        <footer className="auth-foot">
          <p className="meta">Private ledger</p>
          <p className="meta">One account</p>
        </footer>
      </section>
    </main>
  );
}
