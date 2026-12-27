import Link from "next/link";
import { SignupForm } from "./signup-form";

export default function SignupPage() {
  return (
    <main className="auth-page">
      <Link className="auth-brand" href="/" aria-label="Focus Flow home"><span className="brand-mark">FF</span>Focus Flow</Link>
      <section className="auth-card" aria-labelledby="signup-title">
        <div className="auth-eyebrow">Make room for what matters</div>
        <h1 id="signup-title">Create your account</h1>
        <p className="auth-description">One login for School and Work. You’ll choose a mode each time you sign in.</p>
        <SignupForm />
      </section>
    </main>
  );
}
