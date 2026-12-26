"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

export function LoginForm() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setPending(true);

    const formData = new FormData(event.currentTarget);
    const email = String(formData.get("email") ?? "").trim().toLowerCase();
    const password = String(formData.get("password") ?? "");
    const supabase = createSupabaseBrowserClient();

    if (!supabase) {
      setError("Add your Supabase URL and publishable key to apps/web/.env.local first.");
      setPending(false);
      return;
    }

    try {
      const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });
      if (signInError) {
        setError("We couldn't log you in with those details. Check them and try again.");
        setPending(false);
        return;
      }
    } catch {
      setError("We couldn’t connect to Supabase. Check your connection and try again.");
      setPending(false);
      return;
    }

    router.push("/choose-mode");
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit} className="auth-form">
      <label htmlFor="email">Email address</label>
      <input autoComplete="email" id="email" name="email" required type="email" />

      <label htmlFor="password">Password</label>
      <input autoComplete="current-password" id="password" name="password" required type="password" />

      {error && <p className="form-message form-error" role="alert">{error}</p>}

      <button className="auth-submit" disabled={pending} type="submit">
        {pending ? "Logging in…" : "Log in"}
      </button>
      <p className="auth-switch">New to AI Organiser? <Link href="/signup">Create an account</Link></p>
    </form>
  );
}
