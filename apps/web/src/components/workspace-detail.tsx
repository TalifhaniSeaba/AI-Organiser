"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

type Workspace = {
  id: string;
  mode: "school" | "work";
  name: string;
  progress: Record<string, unknown>;
};

const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8080";

async function authorizedRequest(path: string, init: RequestInit = {}) {
  const supabase = createSupabaseBrowserClient();
  if (!supabase) throw new Error("Supabase is not configured.");
  const { data, error } = await supabase.auth.getSession();
  if (error || !data.session) throw new Error("Your session expired. Log in again.");
  const response = await fetch(`${apiBase}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${data.session.access_token}`,
      ...(init.body ? { "Content-Type": "application/json" } : {}),
      ...init.headers,
    },
  });
  if (!response.ok) {
    const rawMessage = await response.text();
    let message = rawMessage;
    try {
      const problem = JSON.parse(rawMessage) as { detail?: string; message?: string; title?: string };
      message = problem.detail ?? problem.message ?? problem.title ?? rawMessage;
    } catch {
      // The API may return a plain-text database or validation error.
    }
    throw new Error(message || `Request failed (${response.status}).`);
  }
  return response;
}

export function WorkspaceDetail({ id }: { id: string }) {
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [note, setNote] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    authorizedRequest(`/api/workspaces/${id}`)
      .then((response) => response.json() as Promise<Workspace>)
      .then((loaded) => {
        if (!active) return;
        setWorkspace(loaded);
        setNote(typeof loaded.progress.note === "string" ? loaded.progress.note : "");
      })
      .catch((loadError: unknown) => {
        if (active) setError(loadError instanceof Error ? loadError.message : "Could not load this workspace.");
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [id]);

  async function saveProgress(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!workspace) return;
    setSaving(true);
    setError("");
    setMessage("");
    try {
      await authorizedRequest(`/api/workspaces/${workspace.id}/progress`, {
        method: "PATCH",
        body: JSON.stringify({ progress: { ...workspace.progress, note } }),
      });
      setWorkspace({ ...workspace, progress: { ...workspace.progress, note } });
      setMessage("Progress saved to this workspace.");
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Could not save your progress.");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <section className="mode-content"><p className="auth-description">Loading workspace…</p></section>;
  }
  if (!workspace) {
    return (
      <section className="mode-content" aria-labelledby="workspace-missing-title">
        <h1 id="workspace-missing-title">Workspace unavailable</h1>
        {error && <p className="form-message form-error" role="alert">{error}</p>}
        <Link className="switch-mode-link" href="/choose-mode">Back to your workspaces</Link>
      </section>
    );
  }

  return (
    <section className="mode-content workspace-detail" aria-labelledby="workspace-title">
      <div className="auth-eyebrow">{workspace.mode === "school" ? "School workspace" : "Work workspace"}</div>
      <h1 id="workspace-title">{workspace.name}</h1>
      <p className="auth-description">Progress here is saved separately from your other workspaces.</p>
      <form className="progress-form" onSubmit={saveProgress}>
        <label htmlFor="workspace-note">Workspace notes</label>
        <textarea
          id="workspace-note"
          onChange={(event) => setNote(event.target.value)}
          placeholder="Add a plan, reminder, or progress update for this workspace."
          rows={7}
          value={note}
        />
        {error && <p className="form-message form-error" role="alert">{error}</p>}
        {message && <p className="form-message form-success" role="status">{message}</p>}
        <button className="auth-submit" disabled={saving} type="submit">
          {saving ? "Saving…" : "Save progress"}
        </button>
      </form>
      <Link className="switch-mode-link" href="/choose-mode">Switch workspace or mode</Link>
    </section>
  );
}
