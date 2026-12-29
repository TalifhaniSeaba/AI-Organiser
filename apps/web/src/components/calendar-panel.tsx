"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

type Task = {
  id: string;
  title: string;
  details: string;
  action_items: string;
  deadline_date: string;
  priority: "low" | "medium" | "high" | "urgent";
  progress: number;
  completed: boolean;
};
type Meeting = { id: string; title: string; attendee_name: string; starts_at: string; ends_at: string; google_meet_url: string; };
type ScheduleItem = {
  id: string;
  title: string;
  details: string;
  weekday: number;
  start_time: string;
  end_time: string;
  location: string;
};
type ScheduleDraft = Omit<ScheduleItem, "id" | "start_time" | "end_time"> & { start_time: string; end_time: string };

const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8080";
const weekdays = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const weekdayShort = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const blankDraft = (): ScheduleDraft => ({ title: "", details: "", weekday: 1, start_time: "09:00", end_time: "10:00", location: "" });

async function apiRequest(path: string, init: RequestInit = {}) {
  const supabase = createSupabaseBrowserClient();
  if (!supabase) throw new Error("Supabase is not configured.");
  const { data, error } = await supabase.auth.getSession();
  if (error || !data.session) throw new Error("Your session expired. Log in again.");
  const response = await fetch(`${apiBase}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${data.session.access_token}`, ...(init.body ? { "Content-Type": "application/json" } : {}), ...init.headers },
  });
  if (!response.ok) {
    const raw = await response.text();
    let message = raw;
    try { const problem = JSON.parse(raw) as { detail?: string; message?: string; title?: string }; message = problem.detail ?? problem.message ?? problem.title ?? raw; } catch { /* plain text response */ }
    throw new Error(message || `Request failed (${response.status}).`);
  }
  return response;
}

function dateKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function displayTime(value: string) { return value.slice(0, 5); }

export function CalendarPanel({ workspaceId, onOpenTask, onOpenMeeting }: { workspaceId: string; onOpenTask: (taskId: string) => void; onOpenMeeting: (meetingId: string) => void }) {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [items, setItems] = useState<ScheduleItem[]>([]);
  const [month, setMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [draft, setDraft] = useState<ScheduleDraft>(blankDraft());
  const [editingId, setEditingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;
    void Promise.all([
      apiRequest(`/api/workspaces/${workspaceId}/tasks`).then((response) => response.json() as Promise<Task[]>),
      apiRequest(`/api/workspaces/${workspaceId}/schedule`).then((response) => response.json() as Promise<ScheduleItem[]>),
      apiRequest(`/api/workspaces/${workspaceId}/meetings`).then((response) => response.json() as Promise<Meeting[]>),
    ]).then(([loadedTasks, loadedItems, loadedMeetings]) => {
      if (active) { setTasks(loadedTasks); setItems(loadedItems); setMeetings(loadedMeetings); }
    }).catch((loadError: unknown) => {
      if (active) setError(loadError instanceof Error ? loadError.message : "Could not load this calendar.");
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [workspaceId]);

  const tasksByDate = useMemo(() => {
    const groups = new Map<string, Task[]>();
    for (const task of tasks) groups.set(task.deadline_date, [...(groups.get(task.deadline_date) ?? []), task]);
    return groups;
  }, [tasks]);

  const meetingsByDate = useMemo(() => {
    const groups = new Map<string, Meeting[]>();
    for (const meeting of meetings) {
      const date = new Date(meeting.starts_at);
      if (Number.isNaN(date.getTime())) continue;
      const key = dateKey(date);
      groups.set(key, [...(groups.get(key) ?? []), meeting]);
    }
    return groups;
  }, [meetings]);

  const itemsByWeekday = useMemo(() => {
    const groups = new Map<number, ScheduleItem[]>();
    for (const item of items) groups.set(item.weekday, [...(groups.get(item.weekday) ?? []), item]);
    return groups;
  }, [items]);

  const cells = useMemo(() => {
    const year = month.getFullYear();
    const monthIndex = month.getMonth();
    const firstWeekday = new Date(year, monthIndex, 1).getDay();
    const dayCount = new Date(year, monthIndex + 1, 0).getDate();
    const totalCells = Math.ceil((firstWeekday + dayCount) / 7) * 7;
    return Array.from({ length: totalCells }, (_, index) => {
      const day = index - firstWeekday + 1;
      return day < 1 || day > dayCount ? null : new Date(year, monthIndex, day);
    });
  }, [month]);

  function editItem(item: ScheduleItem) {
    setEditingId(item.id);
    setDraft({ ...item, start_time: displayTime(item.start_time), end_time: displayTime(item.end_time) });
    setError(""); setMessage("");
  }

  function resetDraft() {
    setEditingId(null); setDraft(blankDraft());
  }

  async function saveScheduleItem(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSaving(true); setError(""); setMessage("");
    try {
      const path = editingId ? `/api/schedule/${editingId}` : `/api/workspaces/${workspaceId}/schedule`;
      const response = await apiRequest(path, {
        method: editingId ? "PATCH" : "POST",
        body: JSON.stringify({ title: draft.title, details: draft.details, weekday: draft.weekday,
          startTime: draft.start_time, endTime: draft.end_time, location: draft.location }),
      });
      const [saved] = await response.json() as ScheduleItem[];
      setItems((current) => editingId ? current.map((item) => item.id === saved.id ? saved : item) : [...current, saved]);
      setMessage(editingId ? "Timetable item updated." : "Timetable item saved.");
      resetDraft();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Could not save this timetable item.");
    } finally { setSaving(false); }
  }

  async function removeItem(item: ScheduleItem) {
    if (!window.confirm(`Delete “${item.title}” from the timetable?`)) return;
    try {
      await apiRequest(`/api/schedule/${item.id}`, { method: "DELETE" });
      setItems((current) => current.filter((entry) => entry.id !== item.id));
      if (editingId === item.id) resetDraft();
    } catch (removeError) { setError(removeError instanceof Error ? removeError.message : "Could not delete this timetable item."); }
  }

  const sortedItems = [...items].sort((left, right) => left.weekday - right.weekday || left.start_time.localeCompare(right.start_time));

  return (
    <div className="calendar-manager" role="tabpanel" aria-label="Calendar">
      <div className="calendar-heading">
        <div><h2>Calendar</h2><p>Task deadlines, meetings, and your saved weekly timetable.</p></div>
        <div className="calendar-month-controls"><button aria-label="Previous month" className="secondary-action" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))} type="button">‹</button><strong>{month.toLocaleDateString(undefined, { month: "long", year: "numeric" })}</strong><button aria-label="Next month" className="secondary-action" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))} type="button">›</button><button className="task-edit" onClick={() => setMonth(new Date(new Date().getFullYear(), new Date().getMonth(), 1))} type="button">Today</button></div>
      </div>
      {error && <p className="form-message form-error" role="alert">{error}</p>}
      {message && <p className="form-message form-success" role="status">{message}</p>}
      <div className="calendar-legend" aria-label="Calendar event colors"><span className="priority-urgent">Urgent</span><span className="priority-high">High</span><span className="priority-medium">Medium</span><span className="priority-low">Low</span><span className="calendar-meeting-legend">Meetings</span><span className="calendar-schedule-legend">Timetable</span></div>
      {loading ? <p className="workspace-empty">Loading calendar…</p> : (
        <div className="calendar-grid" aria-label="Monthly calendar">
          {weekdayShort.map((day) => <div className="calendar-weekday" key={day}>{day}</div>)}
          {cells.map((date, index) => {
            if (!date) return <div aria-hidden="true" className="calendar-day calendar-day-empty" key={`empty-${index}`} />;
            const key = dateKey(date);
            const dayTasks = tasksByDate.get(key) ?? [];
            const dayMeetings = meetingsByDate.get(key) ?? [];
            const dayItems = itemsByWeekday.get(date.getDay()) ?? [];
            const isToday = key === dateKey(new Date());
            return <div className={`calendar-day ${isToday ? "calendar-day-today" : ""}`} key={key}>
              <span className="calendar-day-number">{date.getDate()}</span>
              <div className="calendar-day-events">{dayTasks.map((task) => (
                <button aria-label={`${task.title}, ${task.priority} priority, due ${task.deadline_date}. Select to open task.`} className={`calendar-task-event priority-${task.priority} ${task.completed ? "calendar-task-completed" : ""}`} key={task.id} onClick={() => onOpenTask(task.id)} title={`${task.title}\nPriority: ${task.priority} · ${task.completed ? "Complete" : `${task.progress}% done`}\n${task.details}\nWhat to do: ${task.action_items}\nDue ${task.deadline_date}`} type="button">
                  <span className="calendar-event-title">{task.title}</span>
                  <span className="calendar-task-tooltip" role="tooltip"><strong>{task.title}</strong><span>Priority: {task.priority} · {task.completed ? "Complete" : `${task.progress}% done`}</span>{task.details && <span>{task.details}</span>}{task.action_items && <span>What to do: {task.action_items}</span>}{!task.details && !task.action_items && <span>No extra details</span>}<span>Due {task.deadline_date}</span></span>
                </button>
              ))}{dayMeetings.map((meeting) => {
                const starts = new Date(meeting.starts_at);
                const ends = new Date(meeting.ends_at);
                const startLabel = starts.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
                const endLabel = ends.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
                return <button aria-label={`${meeting.title}, ${startLabel} to ${endLabel}. Open meeting.`} className="calendar-meeting-event" key={`meeting-${meeting.id}`} onClick={() => onOpenMeeting(meeting.id)} type="button"><span className="calendar-event-title">{startLabel} · {meeting.title}</span><span className="calendar-event-tooltip" role="tooltip"><strong>{meeting.title}</strong><span>{startLabel}–{endLabel}</span>{meeting.attendee_name && <span>With {meeting.attendee_name}</span>}{meeting.google_meet_url && <span>Google Meet link added</span>}</span></button>;
              })}{dayItems.map((item) => <button aria-label={`${item.title}, ${weekdays[item.weekday]} ${displayTime(item.start_time)} to ${displayTime(item.end_time)}. Open timetable item.`} className="calendar-schedule-event" key={`schedule-${item.id}-${key}`} onClick={() => { editItem(item); document.getElementById("timetable-form")?.scrollIntoView({ behavior: "smooth", block: "center" }); }} type="button"><span className="calendar-event-title">{displayTime(item.start_time)} · {item.title}</span><span className="calendar-event-tooltip" role="tooltip"><strong>{item.title}</strong><span>{weekdays[item.weekday]} · {displayTime(item.start_time)}–{displayTime(item.end_time)}</span>{item.location && <span>{item.location}</span>}{item.details && <span>{item.details}</span>}</span></button>)}</div>
            </div>;
          })}
        </div>
      )}
      <p className="editor-footnote">Hover or focus an event for details. Select tasks and meetings to open them, or select a timetable item to edit it below.</p>

      <section className="timetable-section" aria-labelledby="timetable-title">
        <div className="calendar-heading timetable-heading"><div><span className="card-kicker">REPEATING WEEKLY</span><h2 id="timetable-title">Timetable maker</h2><p>Save classes, shifts, study blocks, or recurring activities for this workspace.</p></div></div>
        <form className="task-form timetable-form" id="timetable-form" onSubmit={(event) => void saveScheduleItem(event)}>
          <h3>{editingId ? "Edit timetable item" : "Add a timetable item"}</h3>
          <label htmlFor="schedule-title">Name</label>
          <input id="schedule-title" maxLength={120} onChange={(event) => setDraft({ ...draft, title: event.target.value })} required value={draft.title} placeholder="e.g. Mathematics lecture" />
          <div className="task-form-row">
            <div><label htmlFor="schedule-weekday">Day</label><select id="schedule-weekday" onChange={(event) => setDraft({ ...draft, weekday: Number(event.target.value) })} value={draft.weekday}>{weekdays.map((day, index) => <option key={day} value={index}>{day}</option>)}</select></div>
            <div><label htmlFor="schedule-location">Location (optional)</label><input id="schedule-location" maxLength={160} onChange={(event) => setDraft({ ...draft, location: event.target.value })} value={draft.location} placeholder="Room or online" /></div>
          </div>
          <div className="task-form-row">
            <div><label htmlFor="schedule-start">Starts</label><input id="schedule-start" onChange={(event) => setDraft({ ...draft, start_time: event.target.value })} required type="time" value={draft.start_time} /></div>
            <div><label htmlFor="schedule-end">Ends</label><input id="schedule-end" onChange={(event) => setDraft({ ...draft, end_time: event.target.value })} required type="time" value={draft.end_time} /></div>
          </div>
          <label htmlFor="schedule-details">Details</label>
          <textarea id="schedule-details" maxLength={4000} onChange={(event) => setDraft({ ...draft, details: event.target.value })} value={draft.details} rows={2} placeholder="Optional notes or preparation" />
          <div className="task-form-actions"><button className="auth-submit" disabled={saving} type="submit">{saving ? "Saving…" : editingId ? "Save changes" : "Save timetable item"}</button>{editingId && <button className="secondary-action" onClick={resetDraft} type="button">Cancel</button>}</div>
        </form>
        <div className="timetable-list-heading"><h3>Saved weekly timetable</h3><span>{items.length} {items.length === 1 ? "item" : "items"}</span></div>
        {sortedItems.length === 0 ? <p className="workspace-empty">Your saved timetable will appear here.</p> : <div className="timetable-list">{sortedItems.map((item) => (
          <article className="timetable-item" key={item.id}><div className="timetable-time"><strong>{weekdays[item.weekday]}</strong><span>{displayTime(item.start_time)}–{displayTime(item.end_time)}</span></div><div className="timetable-description"><h4>{item.title}</h4>{item.location && <span>{item.location}</span>}{item.details && <p>{item.details}</p>}</div><button className="task-edit" onClick={() => editItem(item)} type="button">Edit</button><button aria-label={`Delete ${item.title}`} className="note-delete" onClick={() => void removeItem(item)} type="button">×</button></article>
        ))}</div>}
      </section>
    </div>
  );
}
