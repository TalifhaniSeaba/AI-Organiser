"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { DeleteWorkspaceDialog } from "@/components/delete-workspace-dialog";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

type WorkspaceMode = "school" | "work";
type Workspace = {
  id: string;
  mode: WorkspaceMode;
  name: string;
  progress: Record<string, unknown>;
};

const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8080";

async function getToken() {
  const supabase = createSupabaseBrowserClient();
  if (!supabase) throw new Error("Supabase is not configured.");
  const { data, error } = await supabase.auth.getSession();
  if (error || !data.session) throw new Error("Your session expired. Log in again.");
  return data.session.access_token;
}

async function apiRequest(path: string, init: RequestInit = {}) {
  const token = await getToken();
  const response = await fetch(`${apiBase}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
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

export function ModeWorkspacePicker() {
  const router = useRouter();
  const [workspaces, setWorkspaces] = useState<Record<WorkspaceMode, Workspace[]>>({ school: [], work: [] });
  const [loading, setLoading] = useState(true);
  const [creatingMode, setCreatingMode] = useState<WorkspaceMode | null>(null);
  const [newName, setNewName] = useState("");
  const [pending, setPending] = useState("");
  const [error, setError] = useState("");
  const [workspaceToDelete, setWorkspaceToDelete] = useState<Workspace | null>(null);
  const [deleteError, setDeleteError] = useState("");

  useEffect(() => {
    let active = true;
    async function loadWorkspaces() {
      try {
        const [schoolResponse, workResponse] = await Promise.all([
          apiRequest("/api/workspaces?mode=school"),
          apiRequest("/api/workspaces?mode=work"),
        ]);
        const [school, work] = await Promise.all([
          schoolResponse.json() as Promise<Workspace[]>,
          workResponse.json() as Promise<Workspace[]>,
        ]);
        if (active) setWorkspaces({ school, work });
      } catch (loadError) {
        if (active) setError(loadError instanceof Error ? loadError.message : "Could not load workspaces.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void loadWorkspaces();
    return () => { active = false; };
  }, []);

  async function createWorkspace(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!creatingMode) return;
    const name = newName.trim();
    if (!name || name.length > 80) {
      setError("Give this workspace a name between 1 and 80 characters.");
      return;
    }

    setPending(`create-${creatingMode}`);
    setError("");
    try {
      const response = await apiRequest("/api/workspaces", {
        method: "POST",
        body: JSON.stringify({ mode: creatingMode, name }),
      });
      const [created] = await response.json() as Workspace[];
      setWorkspaces((current) => ({
        ...current,
        [creatingMode]: [...current[creatingMode], created],
      }));
      router.push(`/workspace/${created.id}`);
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : "Could not create this workspace.");
    } finally {
      setPending("");
      setCreatingMode(null);
      setNewName("");
    }
  }

  async function confirmDeleteWorkspace() {
    const workspace = workspaceToDelete;
    if (!workspace || workspaces[workspace.mode].length <= 1) return;
    setPending(`delete-${workspace.id}`);
    setDeleteError("");
    try {
      await apiRequest(`/api/workspaces/${workspace.id}`, { method: "DELETE" });
      setWorkspaces((current) => ({
        ...current,
        [workspace.mode]: current[workspace.mode].filter((item) => item.id !== workspace.id),
      }));
      setWorkspaceToDelete(null);
    } catch (deleteError) {
      setDeleteError(deleteError instanceof Error ? deleteError.message : "Could not delete this workspace.");
    } finally {
      setPending("");
    }
  }

  const modes: { id: WorkspaceMode; label: string; subtitle: string; icon: string }[] = [
    { id: "school", label: "School", subtitle: "Classes, assignments, and learning plans.", icon: "✎" },
    { id: "work", label: "Work", subtitle: "Projects, priorities, and work plans.", icon: "⌘" },
  ];

  return (
    <div className="workspace-manager">
      {error && <p className="form-message form-error" role="alert">{error}</p>}
      <div className="mode-choice-grid">
        {modes.map((mode) => (
          <section className={`mode-panel ${mode.id}-panel`} key={mode.id} aria-labelledby={`${mode.id}-mode-title`}>
            <div className="mode-panel-heading">
              <span className="card-icon" aria-hidden="true">{mode.icon}</span>
              <div>
                <span className="card-kicker">YOUR {mode.id === "school" ? "LEARNING" : "WORK"} MODE</span>
                <h2 id={`${mode.id}-mode-title`}>{mode.label}</h2>
              </div>
            </div>
            <p className="mode-panel-description">{mode.subtitle}</p>
            {loading ? <p className="workspace-empty">Loading your workspaces…</p> : (
              <div className="workspace-list">
                {workspaces[mode.id].map((workspace) => (
                  <article className="workspace-entry" key={workspace.id}>
                    <Link className="workspace-open" href={`/workspace/${workspace.id}`}>
                      <strong>{workspace.name}</strong>
                      <span>{workspace.progress.note ? "Progress saved" : "Open this workspace"}</span>
                    </Link>
                    {workspaces[mode.id].length > 1 && (
                      <button
                        className="workspace-delete"
                        disabled={pending === `delete-${workspace.id}`}
                        onClick={() => { setDeleteError(""); setWorkspaceToDelete(workspace); }}
                        type="button"
                        aria-label={`Delete ${workspace.name}`}
                        title="Delete workspace"
                      >×</button>
                    )}
                  </article>
                ))}
              </div>
            )}
            {creatingMode === mode.id ? (
              <form className="create-workspace-form" onSubmit={createWorkspace}>
                <label htmlFor={`${mode.id}-workspace-name`}>Name this workspace</label>
                <input
                  autoFocus
                  id={`${mode.id}-workspace-name`}
                  maxLength={80}
                  onChange={(event) => setNewName(event.target.value)}
                  placeholder={mode.id === "school" ? "e.g. Biology semester" : "e.g. Product launch"}
                  required
                  value={newName}
                />
                <div className="create-workspace-actions">
                  <button className="auth-submit" disabled={pending === `create-${mode.id}`} type="submit">
                    {pending === `create-${mode.id}` ? "Creating…" : "Create workspace"}
                  </button>
                  <button className="cancel-create" onClick={() => setCreatingMode(null)} type="button">Cancel</button>
                </div>
              </form>
            ) : (
              <button className="add-workspace" disabled={loading} onClick={() => { setError(""); setCreatingMode(mode.id); }} type="button">
                <span aria-hidden="true">+</span> Create a workspace
              </button>
            )}
          </section>
        ))}
      </div>
      {workspaceToDelete && (
        <DeleteWorkspaceDialog
          error={deleteError}
          onCancel={() => setWorkspaceToDelete(null)}
          onConfirm={() => void confirmDeleteWorkspace()}
          pending={pending === `delete-${workspaceToDelete.id}`}
          workspaceName={workspaceToDelete.name}
        />
      )}
    </div>
  );
}
