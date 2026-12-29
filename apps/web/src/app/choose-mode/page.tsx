import Link from "next/link";
import { redirect } from "next/navigation";
import { SignOutButton } from "@/components/sign-out-button";
import { ModeWorkspacePicker } from "@/components/mode-workspace-picker";
import { getAuthState } from "@/lib/supabase/server";

export default async function ChooseModePage() {
  const auth = await getAuthState();
  if (auth.configured && !auth.user) redirect("/login");

  return (
    <main className="auth-page mode-page">
      <header className="mode-header">
        <Link className="auth-brand" href="/" aria-label="Focus Flow home"><span className="brand-mark">FF</span>Focus Flow</Link>
        {auth.user && <div className="mode-header-actions"><Link className="settings-nav-link" href="/settings">Settings</Link><SignOutButton /></div>}
      </header>
      <section className="mode-content" aria-labelledby="choose-mode-title">
        <div className="auth-eyebrow">Good to have you here</div>
        <h1 id="choose-mode-title">What are you organising today?</h1>
        <p className="auth-description">Choose a mode each time you log in. Your progress in both modes stays saved.</p>
        {!auth.configured && <p className="form-message form-error" role="alert">Set the Supabase environment values in apps/web/.env.local to use your account.</p>}
        {auth.user && (
          <ModeWorkspacePicker />
        )}
      </section>
    </main>
  );
}
