import Link from "next/link";
import { redirect } from "next/navigation";
import { SettingsPanel } from "@/components/settings-panel";
import { getAuthState } from "@/lib/supabase/server";

export default async function SettingsPage() {
  const auth = await getAuthState();
  if (!auth.configured || !auth.user) redirect("/login");
  const fullName = typeof auth.user.user_metadata.full_name === "string" ? auth.user.user_metadata.full_name : "";

  return <main className="auth-page mode-page">
    <header className="mode-header"><Link className="auth-brand" href="/choose-mode"><span className="brand-mark">FF</span>All workspaces</Link><Link className="settings-nav-link" href="/choose-mode">Back to workspaces</Link></header>
    <section className="settings-page" aria-labelledby="settings-heading">
      <div className="auth-eyebrow">YOUR ACCOUNT</div><h1 id="settings-heading">Settings</h1><p className="auth-description">Manage your profile, appearance, and account access.</p>
      <SettingsPanel initialName={fullName} initialEmail={auth.user.email ?? ""} supportEmail={process.env.NEXT_PUBLIC_SUPPORT_EMAIL ?? "u23657350@tuks.co.za"} />
    </section>
  </main>;
}
