import Link from "next/link";
import { redirect } from "next/navigation";
import { SignOutButton } from "@/components/sign-out-button";
import { WorkspaceDetail } from "@/components/workspace-detail";
import { getAuthState } from "@/lib/supabase/server";

export default async function WorkspacePage({ params }: { params: Promise<{ id: string }> }) {
  const auth = await getAuthState();
  if (!auth.configured || !auth.user) redirect("/login");
  const { id } = await params;

  return (
    <main className="auth-page mode-page">
      <header className="mode-header">
        <Link className="auth-brand" href="/choose-mode"><span className="brand-mark">FF</span>All workspaces</Link>
        <div className="mode-header-actions"><Link className="settings-nav-link" href="/settings">Settings</Link><SignOutButton /></div>
      </header>
      <WorkspaceDetail id={id} />
    </main>
  );
}
