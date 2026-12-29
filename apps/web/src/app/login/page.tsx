import Link from "next/link";
import { LoginForm } from "./login-form";

type LoginPageProps = {
  searchParams: Promise<{ message?: string }>;
};

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const { message } = await searchParams;

  return (
    <main className="auth-page">
      <Link className="auth-brand" href="/" aria-label="Focus Flow home"><span className="brand-mark">FF</span>Focus Flow</Link>
      <section className="auth-card" aria-labelledby="login-title">
        <div className="auth-eyebrow">Welcome back</div>
        <h1 id="login-title">Log in</h1>
        <p className="auth-description">Sign in, then choose School or Work. Your progress is saved in each mode.</p>
        {message === "confirmation-failed" && (
          <p className="form-message form-error" role="alert">That confirmation link could not be verified. Request a new signup email and try again.</p>
        )}
        <LoginForm />
      </section>
    </main>
  );
}
