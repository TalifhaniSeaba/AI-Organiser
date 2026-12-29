"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

export function SignOutButton() {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function signOut() {
    setError("");
    setPending(true);
    const supabase = createSupabaseBrowserClient();
    if (supabase) {
      try {
        const { error: signOutError } = await supabase.auth.signOut();
        if (signOutError) {
          setError("Could not log out. Please try again.");
          setPending(false);
          return;
        }
      } catch {
        setError("Could not log out. Please try again.");
        setPending(false);
        return;
      }
    }
    router.replace("/");
    router.refresh();
  }

  return (
    <div className="sign-out-wrap">
      <button className="sign-out-button" disabled={pending} onClick={signOut} type="button">
        {pending ? "Logging out…" : "Log out"}
      </button>
      {error && <span className="sign-out-error" role="alert">{error}</span>}
    </div>
  );
}
