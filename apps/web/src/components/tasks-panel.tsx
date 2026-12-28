"use client";

import { useEffect, useState, type FormEvent } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

type Task = {
  id: string;
  workspace_id: string;
  title: string;
  details: string;
  action_items: string;
  issued_at: string;
  deadline_date: string;
  priority: "low" | "medium" | "high" | "urgent";
  progress: number;
  completed: boolean;
};

type Draft = Pick<Task, "title" | "details" | "action_items" | "deadline_date" | "priority" | "progress" | "completed">;
const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8080";
const today = () => {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
};
const newDraft = (): Draft => ({ title: "", details: "", action_items: "", deadline_date: "", priority: "medium", progress: 0, completed: false });

async function apiRequest(path: string, init: RequestInit = {}) {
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
    const body = await response.text();
    let message = body;
    try { const problem = JSON.parse(body) as { detail?: string; message?: string; title?: string }; message = problem.detail ?? problem.message ?? problem.title ?? body; } catch { /* plain text response */ }
    throw new Error(message || `Request failed (${response.status}).`);
  }
  return response;
}

function daysUntil(date: string) {
  const target = new Date(`${date}T00:00:00Z`).getTime();
  const start = new Date(`${today()}T00:00:00Z`).getTime();
  return Math.round((target - start) / 86_400_000);
}

export function TasksPanel({ workspaceId, focusTaskId }: { workspaceId: string; focusTaskId?: string | null }) {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [draft, setDraft] = useState<Draft>(newDraft());
  const [editingId, setEditingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;
    void apiRequest(`/api/workspaces/${workspaceId}/tasks`)
      .then(async (response) => { const rows = await response.json() as Task[]; if (active) setTasks(rows); })
      .catch((loadError: unknown) => { if (active) setError(loadError instanceof Error ? loadError.message : "Could not load tasks."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [workspaceId]);

  useEffect(() => {
    if (!focusTaskId || tasks.length === 0) return;
    document.getElementById(`task-${focusTaskId}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [focusTaskId, tasks]);

  function startEdit(task: Task) {
    setEditingId(task.id);
    setDraft({ title: task.title, details: task.details, action_items: task.action_items, deadline_date: task.deadline_date, priority: task.priority, progress: task.progress, completed: task.completed });
    setError("");
    setMessage("");
  }

  function resetDraft() {
    setEditingId(null);
    setDraft(newDraft());
    setError("");
  }

  async function saveTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true); setError(""); setMessage("");
    try {
      const path = editingId ? `/api/tasks/${editingId}` : `/api/workspaces/${workspaceId}/tasks`;
      const response = await apiRequest(path, {
        method: editingId ? "PATCH" : "POST",
        body: JSON.stringify({ title: draft.title, details: draft.details, actionItems: draft.action_items,
          deadlineDate: draft.deadline_date, priority: draft.priority, progress: draft.progress, completed: draft.completed }),
      });
      const [saved] = await response.json() as Task[];
      setTasks((current) => editingId ? current.map((task) => task.id === saved.id ? saved : task) : [saved, ...current]);
      setMessage(editingId ? "Task updated." : "Task created.");
      resetDraft();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Could not save this task.");
    } finally { setSaving(false); }
  }

  async function toggleComplete(task: Task) {
    try {
      const response = await apiRequest(`/api/tasks/${task.id}`, {
        method: "PATCH",
        body: JSON.stringify({ title: task.title, details: task.details, actionItems: task.action_items, deadlineDate: task.deadline_date,
          priority: task.priority, progress: task.completed ? 0 : 100, completed: !task.completed }),
      });
      const [saved] = await response.json() as Task[];
      setTasks((current) => current.map((item) => item.id === saved.id ? saved : item));
    } catch (updateError) { setError(updateError instanceof Error ? updateError.message : "Could not update task status."); }
  }

  async function deleteTask(task: Task) {
    if (!window.confirm(`Delete “${task.title}”?`)) return;
    try {
      await apiRequest(`/api/tasks/${task.id}`, { method: "DELETE" });
      setTasks((current) => current.filter((item) => item.id !== task.id));
      if (editingId === task.id) resetDraft();
    } catch (deleteError) { setError(deleteError instanceof Error ? deleteError.message : "Could not delete task."); }
  }

  const reminders = tasks.filter((task) => !task.completed && daysUntil(task.deadline_date) === 2);
  const priorityOrder = { urgent: 0, high: 1, medium: 2, low: 3 };
  const sortedTasks = [...tasks].sort((left, right) => priorityOrder[left.priority] - priorityOrder[right.priority]
    || left.deadline_date.localeCompare(right.deadline_date));

  return (
    <div className="task-manager" role="tabpanel" aria-label="Tasks">
      <div className="feature-panel-heading">
        <div><h2>Tasks</h2><p>Track deadlines, instructions, and progress for this workspace.</p></div>
        <button className="secondary-action" onClick={resetDraft} type="button">+ New task</button>
      </div>
      {error && <p className="form-message form-error" role="alert">{error}</p>}
      {message && <p className="form-message form-success" role="status">{message}</p>}
      {reminders.length > 0 && <aside className="task-reminders" aria-live="polite"><strong>Deadline reminder · due in two days</strong>{reminders.map((task) => <p key={task.id}><span>{task.title}</span> · due {task.deadline_date}</p>)}</aside>}
      <form className="task-form" onSubmit={(event) => void saveTask(event)}>
        <h3>{editingId ? "Edit task" : "Create a task"}</h3>
        <label htmlFor="task-title">Task name</label>
        <input id="task-title" maxLength={120} onChange={(event) => setDraft({ ...draft, title: event.target.value })} required value={draft.title} placeholder="e.g. Submit research proposal" />
        <label htmlFor="task-details">Details</label>
        <textarea id="task-details" maxLength={10000} onChange={(event) => setDraft({ ...draft, details: event.target.value })} value={draft.details} rows={3} placeholder="What is this task for?" />
        <label htmlFor="task-actions">What to do</label>
        <textarea id="task-actions" maxLength={10000} onChange={(event) => setDraft({ ...draft, action_items: event.target.value })} value={draft.action_items} rows={3} placeholder="List the steps or instructions." />
        <label htmlFor="task-priority">Priority</label>
        <select id="task-priority" onChange={(event) => setDraft({ ...draft, priority: event.target.value as Draft["priority"] })} value={draft.priority}>
          <option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option><option value="urgent">Urgent</option>
        </select>
        <div className="task-form-row">
          <div><label htmlFor="task-deadline">Deadline</label><input id="task-deadline" min={today()} onChange={(event) => setDraft({ ...draft, deadline_date: event.target.value })} required type="date" value={draft.deadline_date} /></div>
          <div><label htmlFor="task-progress">Progress · {draft.progress}%</label><input id="task-progress" max={100} min={0} onChange={(event) => setDraft({ ...draft, progress: Number(event.target.value) })} type="range" value={draft.progress} /></div>
        </div>
        <div className="task-form-actions"><button className="auth-submit" disabled={saving} type="submit">{saving ? "Saving…" : editingId ? "Save task" : "Create task"}</button>{editingId && <button className="secondary-action" onClick={resetDraft} type="button">Cancel edit</button>}</div>
      </form>
      <div className="task-list-heading"><h3>Your tasks</h3><span>{tasks.filter((task) => task.completed).length} of {tasks.length} complete</span></div>
      {loading ? <p className="workspace-empty">Loading tasks…</p> : tasks.length === 0 ? <p className="workspace-empty">No tasks yet. Create one above to get started.</p> : (
        <div className="task-list">{sortedTasks.map((task) => {
          const remaining = daysUntil(task.deadline_date);
          return <article className={`task-card ${task.completed ? "task-completed" : ""} ${focusTaskId === task.id ? "task-focused" : ""}`} id={`task-${task.id}`} key={task.id}>
            <div className="task-card-title"><label><input checked={task.completed} onChange={() => void toggleComplete(task)} type="checkbox" /><span className="visually-hidden">Mark {task.title} as complete</span></label><h4>{task.title}</h4><span className={`task-priority priority-${task.priority}`}>{task.priority}</span><button className="task-edit" onClick={() => startEdit(task)} type="button">Edit</button><button className="note-delete" aria-label={`Delete ${task.title}`} onClick={() => void deleteTask(task)} type="button">×</button></div>
            {task.details && <p className="task-details">{task.details}</p>}
            {task.action_items && <div className="task-instructions"><strong>What to do</strong><p>{task.action_items}</p></div>}
            <div className="task-dates"><span>Issued {task.issued_at}</span><span className={remaining < 0 && !task.completed ? "task-overdue" : ""}>Due {task.deadline_date}{!task.completed && (remaining < 0 ? " · overdue" : remaining === 0 ? " · today" : remaining <= 2 ? ` · ${remaining} days left` : "")}</span></div>
            <div className="task-progress"><div><span>Progress</span><strong>{task.completed ? 100 : task.progress}%</strong></div><progress max={100} value={task.completed ? 100 : task.progress} /></div>
          </article>;
        })}</div>
      )}
      <p className="editor-footnote">We’ll show an in-app reminder and email your registered account address two days before each deadline.</p>
    </div>
  );
}
