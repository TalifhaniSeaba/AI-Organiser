"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

export function SignupForm() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");

    const formData = new FormData(event.currentTarget);
    const fullName = String(formData.get("fullName") ?? "").trim();
    const email = String(formData.get("email") ?? "").trim().toLowerCase();
    const password = String(formData.get("password") ?? "");
    const confirmPassword = String(formData.get("confirmPassword") ?? "");

    if (fullName.length < 2 || fullName.length > 80) {
      setError("Enter a name between 2 and 80 characters.");
      return;
    }
    if (password !== confirmPassword) {
      setError("The passwords do not match.");
      return;
    }

    const supabase = createSupabaseBrowserClient();
    if (!supabase) {
      setError("Add your Supabase URL and publishable key to apps/web/.env.local first.");
      return;
    }

    setPending(true);
    try {
      const { data, error: signUpError } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: { full_name: fullName },
          emailRedirectTo: `${window.location.origin}/auth/callback`,
        },
      });

      if (signUpError) {
        setError(signUpError.message);
        setPending(false);
        return;
      }

      if (data.session) {
        router.push("/choose-mode");
        router.refresh();
        return;
      }

      setMessage("Check your email for a confirmation link. After confirming, you’ll choose School or Work.");
      setPending(false);
    } catch {
      setError("We couldn’t connect to Supabase. Check your connection and try again.");
      setPending(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="auth-form">
      <label htmlFor="fullName">Full name</label>
      <input autoComplete="name" id="fullName" maxLength={80} minLength={2} name="fullName" required />

      <label htmlFor="email">Email address</label>
      <input autoComplete="email" id="email" name="email" required type="email" />

      <label htmlFor="password">Password</label>
      <input autoComplete="new-password" id="password" minLength={8} name="password" required type="password" />

      <label htmlFor="confirmPassword">Confirm password</label>
      <input autoComplete="new-password" id="confirmPassword" minLength={8} name="confirmPassword" required type="password" />

      {error && <p className="form-message form-error" role="alert">{error}</p>}
      {message && <p className="form-message form-success" role="status">{message}</p>}

      <button className="auth-submit" disabled={pending} type="submit">
        {pending ? "Creating account…" : "Create account"}
      </button>
      <p className="auth-switch">Already have an account? <Link href="/login">Log in</Link></p>
    </form>
  );
}
