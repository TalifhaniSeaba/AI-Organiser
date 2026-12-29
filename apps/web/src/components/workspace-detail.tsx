"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { DeleteNoteDialog } from "@/components/delete-note-dialog";
import { TasksPanel } from "@/components/tasks-panel";
import { CalendarPanel } from "@/components/calendar-panel";
import { MeetingsPanel } from "@/components/meetings-panel";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

type Workspace = {
  id: string;
  mode: "school" | "work";
  name: string;
  progress: Record<string, unknown>;
};

type NoteSource = "typed" | "pdf" | "image" | "voice" | "summary";
type Note = {
  id: string;
  workspace_id: string;
  title: string;
  content: string;
  source_type: NoteSource;
  source_file_name: string | null;
  created_at: string;
  updated_at: string;
};

type ExtractedDocument = { text: string; sourceType: "pdf" | "image"; fileName: string };
type VoiceTranscript = { transcript: string; fileName: string };
type AiResource = { title: string; kind: string; reason: string; url: string };
type AiSummary = { note: Note; summary: string; additionalContext: string; resources: AiResource[] };
type ActivityType = "quiz" | "exercise" | "flashcards" | "mock-exam";
type StudyActivityItem = { kind?: string; prompt: string; options?: string[]; answer: string; explanation: string };
type StudyActivity = { title: string; intro: string; items: StudyActivityItem[]; resources: { title: string; url: string; reason: string }[] };
type FeatureTab = "notes" | "summary" | "activities" | "tasks" | "calendar" | "meetings";

const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8080";

async function authorizedRequest(path: string, init: RequestInit = {}) {
  const supabase = createSupabaseBrowserClient();
  if (!supabase) throw new Error("Supabase is not configured.");
  const { data, error } = await supabase.auth.getSession();
  if (error || !data.session) throw new Error("Your session expired. Log in again.");
  const bodyIsForm = typeof FormData !== "undefined" && init.body instanceof FormData;
  const response = await fetch(`${apiBase}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${data.session.access_token}`,
      ...(init.body && !bodyIsForm ? { "Content-Type": "application/json" } : {}),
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

function fileTitle(fileName: string) {
  const title = fileName.replace(/\.[^.]+$/, "").trim() || "Uploaded notes";
  return title.slice(0, 120);
}

function sourceLabel(note: Note) {
  if (note.source_type === "pdf") return "PDF";
  if (note.source_type === "image") return "Image · OCR";
  if (note.source_type === "voice") return "Voice transcript";
  if (note.source_type === "summary") return "Summary";
  return "Written note";
}

export function WorkspaceDetail({ id }: { id: string }) {
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [notes, setNotes] = useState<Note[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState("");
  const [draftContent, setDraftContent] = useState("");
  const [draftSource, setDraftSource] = useState<"typed" | "pdf" | "image" | "voice">("typed");
  const [draftFileName, setDraftFileName] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<FeatureTab>("notes");
  const [focusedTaskId, setFocusedTaskId] = useState<string | null>(null);
  const [focusedMeetingId, setFocusedMeetingId] = useState<string | null>(null);
  const [latestSummary, setLatestSummary] = useState<Note | null>(null);
  const [summaryDetails, setSummaryDetails] = useState<Omit<AiSummary, "note"> | null>(null);
  const [activityType, setActivityType] = useState<ActivityType>("quiz");
  const [activityCount, setActivityCount] = useState(8);
  const [searchWeb, setSearchWeb] = useState(false);
  const [activity, setActivity] = useState<StudyActivity | null>(null);
  const [creatingActivity, setCreatingActivity] = useState(false);
  const [revealedAnswers, setRevealedAnswers] = useState<number[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [extracting, setExtracting] = useState(false);
  const [summarizing, setSummarizing] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [noteToDelete, setNoteToDelete] = useState<Note | null>(null);
  const [deletingNote, setDeletingNote] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const [recording, setRecording] = useState(false);
  const [voiceFile, setVoiceFile] = useState<File | null>(null);
  const [transcribing, setTranscribing] = useState(false);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recordingStreamRef = useRef<MediaStream | null>(null);
  const recordingChunksRef = useRef<Blob[]>([]);

  useEffect(() => {
    let active = true;
    async function loadWorkspace() {
      try {
        const [workspaceResponse, notesResponse] = await Promise.all([
          authorizedRequest(`/api/workspaces/${id}`),
          authorizedRequest(`/api/workspaces/${id}/notes`),
        ]);
        const loadedWorkspace = await workspaceResponse.json() as Workspace;
        let loadedNotes = await notesResponse.json() as Note[];

        // Keep notes written before the reusable notes library was added.
        const previousNote = loadedWorkspace.progress.note;
        if (loadedNotes.length === 0 && typeof previousNote === "string" && previousNote.trim()) {
          const migrationResponse = await authorizedRequest(`/api/workspaces/${id}/notes`, {
            method: "POST",
            body: JSON.stringify({
              title: "Previous workspace notes",
              content: previousNote,
              sourceType: "typed",
              sourceFileName: null,
            }),
          });
          loadedNotes = await migrationResponse.json() as Note[];
        }
        if (active) {
          setWorkspace(loadedWorkspace);
          setNotes(loadedNotes);
          setLatestSummary(loadedNotes.find((note) => note.source_type === "summary") ?? null);
          if (loadedNotes[0]) {
            setEditingId(loadedNotes[0].id);
            setDraftTitle(loadedNotes[0].title);
            setDraftContent(loadedNotes[0].content);
            setDraftSource(loadedNotes[0].source_type === "image" || loadedNotes[0].source_type === "pdf" || loadedNotes[0].source_type === "voice"
              ? loadedNotes[0].source_type
              : "typed");
            setDraftFileName(loadedNotes[0].source_file_name);
          }
        }
      } catch (loadError) {
        if (active) setError(loadError instanceof Error ? loadError.message : "Could not load this workspace.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void loadWorkspace();
    return () => {
      active = false;
      recordingStreamRef.current?.getTracks().forEach((track) => track.stop());
    };
  }, [id]);

  function startNewNote() {
    setEditingId(null);
    setDraftTitle("");
    setDraftContent("");
    setDraftSource("typed");
    setDraftFileName(null);
    setMessage("");
    setError("");
    setActiveTab("notes");
  }

  function editNote(note: Note) {
    setEditingId(note.id);
    setDraftTitle(note.title);
    setDraftContent(note.content);
    setDraftSource(note.source_type === "pdf" || note.source_type === "image" || note.source_type === "voice" ? note.source_type : "typed");
    setDraftFileName(note.source_file_name);
    setMessage("");
    setError("");
    setActiveTab("notes");
  }

  function toggleSelected(noteId: string) {
    setSelectedIds((current) => current.includes(noteId)
      ? current.filter((selectedId) => selectedId !== noteId)
      : current.length < 8 ? [...current, noteId] : current);
  }

  async function saveNote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!workspace) return;
    setSaving(true);
    setMessage("");
    setError("");
    try {
      const path = editingId ? `/api/notes/${editingId}` : `/api/workspaces/${workspace.id}/notes`;
      const response = await authorizedRequest(path, {
        method: editingId ? "PATCH" : "POST",
        body: JSON.stringify(editingId
          ? { title: draftTitle, content: draftContent }
          : {
              title: draftTitle,
              content: draftContent,
              sourceType: draftSource,
              sourceFileName: draftFileName,
            }),
      });
      const [savedNote] = await response.json() as Note[];
      setNotes((current) => editingId
        ? current.map((note) => note.id === savedNote.id ? savedNote : note)
        : [savedNote, ...current]);
      setEditingId(savedNote.id);
      setDraftTitle(savedNote.title);
      setDraftContent(savedNote.content);
      setDraftSource(savedNote.source_type === "pdf" || savedNote.source_type === "image" || savedNote.source_type === "voice" ? savedNote.source_type : "typed");
      setDraftFileName(savedNote.source_file_name);
      setMessage(editingId ? "Note saved." : "Note added to this workspace.");
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Could not save this note.");
    } finally {
      setSaving(false);
    }
  }

  async function uploadDocuments(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (!files.length) return;
    const invalid = files.find((file) => file.size > 15 * 1024 * 1024);
    if (files.length > 10) {
      setError("Choose no more than ten files at a time.");
      return;
    }
    if (invalid) {
      setError(`${invalid.name} is larger than 15 MB. Choose a smaller file.`);
      return;
    }
    if (files.reduce((total, file) => total + file.size, 0) > 60 * 1024 * 1024) {
      setError("The combined upload must be 60 MB or smaller.");
      return;
    }

    const formData = new FormData();
    formData.append("workspaceId", id);
    files.forEach((file) => formData.append("files", file));
    setExtracting(true);
    setMessage("");
    setError("");
    let savedCount = 0;
    try {
      const response = await authorizedRequest("/api/documents/extract", { method: "POST", body: formData });
      const extracted = await response.json() as { documents: ExtractedDocument[] };
      const savedNotes: Note[] = [];
      for (const document of extracted.documents) {
        const saveResponse = await authorizedRequest(`/api/workspaces/${id}/notes`, {
          method: "POST",
          body: JSON.stringify({
            title: fileTitle(document.fileName),
            content: document.text,
            sourceType: document.sourceType,
            sourceFileName: document.fileName,
          }),
        });
        const [savedNote] = await saveResponse.json() as Note[];
        savedNotes.push(savedNote);
        savedCount++;
      }
      setNotes((current) => [...savedNotes.reverse(), ...current]);
      if (savedNotes[0]) editNote(savedNotes[0]);
      setMessage(`Extracted and saved ${savedCount} ${savedCount === 1 ? "file" : "files"}. Every readable page is included in its note.`);
    } catch (uploadError) {
      const partialMessage = savedCount > 0 ? ` ${savedCount} ${savedCount === 1 ? "note was" : "notes were"} saved before the error.` : "";
      setError(`${uploadError instanceof Error ? uploadError.message : "Could not extract these files."}${partialMessage}`);
    } finally {
      setExtracting(false);
    }
  }

  async function startVoiceRecording() {
    setError("");
    setMessage("");
    setVoiceFile(null);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setError("Voice recording is not supported by this browser. Upload an audio file instead.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const preferredType = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"]
        .find((type) => MediaRecorder.isTypeSupported(type));
      const recorder = preferredType ? new MediaRecorder(stream, { mimeType: preferredType }) : new MediaRecorder(stream);
      recordingStreamRef.current = stream;
      recordingChunksRef.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) recordingChunksRef.current.push(event.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(recordingChunksRef.current, { type: recorder.mimeType || "audio/webm" });
        const extension = blob.type.includes("mp4") ? "m4a" : "webm";
        setVoiceFile(new File([blob], `voice-note-${new Date().toISOString().slice(0, 10)}.${extension}`, { type: blob.type }));
        stream.getTracks().forEach((track) => track.stop());
        recordingStreamRef.current = null;
        setRecording(false);
      };
      recorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch (recordError) {
      recordingStreamRef.current?.getTracks().forEach((track) => track.stop());
      recordingStreamRef.current = null;
      setError(recordError instanceof Error ? `Could not start recording: ${recordError.message}` : "Could not start recording. Check microphone permissions.");
    }
  }

  function stopVoiceRecording() {
    if (recorderRef.current?.state === "recording") recorderRef.current.stop();
  }

  async function transcribeVoiceNote(file: File) {
    if (!workspace) return;
    if (file.size > 20 * 1024 * 1024) {
      setError("Audio files must be 20 MB or smaller.");
      return;
    }
    setTranscribing(true);
    setError("");
    setMessage("");
    try {
      const formData = new FormData();
      formData.append("workspaceId", workspace.id);
      formData.append("audio", file);
      const response = await authorizedRequest("/api/voice-notes/transcribe", { method: "POST", body: formData });
      const result = await response.json() as VoiceTranscript;
      const title = fileTitle(result.fileName || file.name);
      const saveResponse = await authorizedRequest(`/api/workspaces/${workspace.id}/notes`, {
        method: "POST",
        body: JSON.stringify({ title, content: result.transcript, sourceType: "voice", sourceFileName: result.fileName || file.name }),
      });
      const [savedNote] = await saveResponse.json() as Note[];
      setNotes((current) => [savedNote, ...current]);
      setVoiceFile(null);
      editNote(savedNote);
      setMessage("Transcript saved to this workspace. Review and edit it below.");
    } catch (transcribeError) {
      setError(transcribeError instanceof Error ? transcribeError.message : "Could not transcribe this recording.");
    } finally {
      setTranscribing(false);
    }
  }

  async function tidyNotes() {
    setSaving(true);
    setMessage("");
    setError("");
    try {
      const response = await authorizedRequest("/api/notes/tidy", {
        method: "POST",
        body: JSON.stringify({ content: draftContent }),
      });
      const result = await response.json() as { content: string };
      setDraftContent(result.content);
      setMessage("Whitespace and line breaks tidied. Review the text, then save it.");
    } catch (tidyError) {
      setError(tidyError instanceof Error ? tidyError.message : "Could not tidy this note.");
    } finally {
      setSaving(false);
    }
  }

  async function makeReadable() {
    setSaving(true);
    setMessage("");
    setError("");
    try {
      const response = await authorizedRequest("/api/notes/make-readable", {
        method: "POST",
        body: JSON.stringify({ content: draftContent }),
      });
      const result = await response.json() as { content: string };
      setDraftContent(result.content);
      setMessage("Gemini rewrote the draft. Review the changes, then save the note.");
    } catch (rewriteError) {
      setError(rewriteError instanceof Error ? rewriteError.message : "Could not rewrite these notes.");
    } finally {
      setSaving(false);
    }
  }

  async function confirmDeleteNote() {
    if (!noteToDelete) return;
    const note = noteToDelete;
    setDeletingNote(true);
    setDeleteError("");
    try {
      await authorizedRequest(`/api/notes/${note.id}`, { method: "DELETE" });
      setNotes((current) => current.filter((item) => item.id !== note.id));
      setSelectedIds((current) => current.filter((selectedId) => selectedId !== note.id));
      if (editingId === note.id) startNewNote();
      if (latestSummary?.id === note.id) {
        setLatestSummary(null);
        setSummaryDetails(null);
      }
      setMessage("Note deleted.");
      setNoteToDelete(null);
    } catch (deleteError) {
      setDeleteError(deleteError instanceof Error ? deleteError.message : "Could not delete this note.");
    } finally {
      setDeletingNote(false);
    }
  }

  async function createSummary() {
    if (selectedIds.length === 0) return;
    setSummarizing(true);
    setMessage("");
    setError("");
    try {
      const response = await authorizedRequest(`/api/workspaces/${id}/summaries`, {
        method: "POST",
        body: JSON.stringify({ noteIds: selectedIds }),
      });
      const result = await response.json() as AiSummary;
      setNotes((current) => [result.note, ...current]);
      setLatestSummary(result.note);
      setSummaryDetails({
        summary: result.summary,
        additionalContext: result.additionalContext,
        resources: result.resources,
      });
      setMessage("Summary created and saved to your notes.");
    } catch (summaryError) {
      setError(summaryError instanceof Error ? summaryError.message : "Could not summarize these notes.");
    } finally {
      setSummarizing(false);
    }
  }

  async function createActivity() {
    if (!selectedIds.length) return;
    setCreatingActivity(true);
    setMessage("");
    setError("");
    setRevealedAnswers([]);
    try {
      const response = await authorizedRequest(`/api/workspaces/${id}/activities`, {
        method: "POST",
        body: JSON.stringify({ noteIds: selectedIds, type: activityType, itemCount: activityCount, searchWeb }),
      });
      setActivity(await response.json() as StudyActivity);
      setMessage("Your activity is ready.");
    } catch (activityError) {
      setError(activityError instanceof Error ? activityError.message : "Could not create this activity.");
    } finally {
      setCreatingActivity(false);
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
    <section className="workspace-detail-page" aria-labelledby="workspace-title">
      <div className="auth-eyebrow">{workspace.mode === "school" ? "School workspace" : "Work workspace"}</div>
      <div className="workspace-title-row">
        <div>
          <h1 id="workspace-title">{workspace.name}</h1>
          <p className="auth-description">Keep notes here, then reuse any combination in a summary.</p>
        </div>
        <Link className="switch-mode-link" href="/choose-mode">Switch workspace</Link>
      </div>

      <div className="feature-tabs" role="tablist" aria-label="Workspace features">
        <button aria-selected={activeTab === "notes"} className={activeTab === "notes" ? "feature-tab active" : "feature-tab"} onClick={() => setActiveTab("notes")} role="tab" type="button">Notes</button>
        <button aria-selected={activeTab === "summary"} className={activeTab === "summary" ? "feature-tab active" : "feature-tab"} onClick={() => setActiveTab("summary")} role="tab" type="button">Summary</button>
        {workspace.mode === "school" && <button aria-selected={activeTab === "activities"} className={activeTab === "activities" ? "feature-tab active" : "feature-tab"} onClick={() => setActiveTab("activities")} role="tab" type="button">Activities</button>}
        <button aria-selected={activeTab === "tasks"} className={activeTab === "tasks" ? "feature-tab active" : "feature-tab"} onClick={() => setActiveTab("tasks")} role="tab" type="button">Tasks</button>
        <button aria-selected={activeTab === "calendar"} className={activeTab === "calendar" ? "feature-tab active" : "feature-tab"} onClick={() => setActiveTab("calendar")} role="tab" type="button">Calendar</button>
        {workspace.mode === "work" && <button aria-selected={activeTab === "meetings"} className={activeTab === "meetings" ? "feature-tab active" : "feature-tab"} onClick={() => setActiveTab("meetings")} role="tab" type="button">Meetings</button>}
        <button className="feature-tab future-tab" disabled type="button">Study plan <span>Later</span></button>
      </div>

      {activeTab === "activities" ? <div className="activities-layout">
        <aside className="notes-library" aria-label="Select saved notes for an activity">
          <div className="notes-library-heading"><div><span className="card-kicker">YOUR LIBRARY</span><h2>Saved notes</h2></div></div>
          <p className="notes-library-hint">Select up to eight notes to use as the source for your activity.</p>
          {notes.length === 0 ? <p className="workspace-empty">Add notes first, then create an activity.</p> : <div className="saved-note-list">{notes.map((note) => <article className={`saved-note ${selectedIds.includes(note.id) ? "selected-note" : ""}`} key={note.id}><label className="note-select" title={`Use ${note.title} in an activity`}><input checked={selectedIds.includes(note.id)} disabled={!selectedIds.includes(note.id) && selectedIds.length >= 8} onChange={() => toggleSelected(note.id)} type="checkbox" /><span className="visually-hidden">Use {note.title} in an activity</span></label><div className="saved-note-open"><strong>{note.title}</strong><span>{sourceLabel(note)}</span></div></article>)}</div>}
          <p className="selection-count">{selectedIds.length} of 8 selected</p>
        </aside>
        <div className="feature-panel activity-panel" role="tabpanel" aria-label="Activities">
          {error && <p className="form-message form-error" role="alert">{error}</p>}{message && <p className="form-message form-success" role="status">{message}</p>}
          <div className="feature-panel-heading"><div><span className="card-kicker">SCHOOL MODE</span><h2>Build a study activity</h2><p>Turn your selected notes into practice you can use right away.</p></div></div>
          <div className="activity-type-grid" role="group" aria-label="Activity type">
            {([{ id: "quiz", name: "Quiz", icon: "◉", description: "Multiple choice with answers" }, { id: "exercise", name: "Exercises", icon: "✎", description: "Short and written practice" }, { id: "flashcards", name: "Flashcards", icon: "▤", description: "Recall prompts and answers" }, { id: "mock-exam", name: "Mock exam", icon: "▣", description: "A structured question paper" }] as const).map((item) => <button aria-pressed={activityType === item.id} className={`activity-type-card ${activityType === item.id ? "active" : ""}`} key={item.id} onClick={() => setActivityType(item.id)} type="button"><span className="activity-type-icon">{item.icon}</span><strong>{item.name}</strong><small>{item.description}</small></button>)}
          </div>
          <div className="activity-settings"><label htmlFor="activity-count">{activityType === "flashcards" ? "Number of cards" : activityType === "mock-exam" ? "Number of questions" : "Number of items"}</label><select id="activity-count" onChange={(event) => setActivityCount(Number(event.target.value))} value={activityCount}>{[5, 8, 10, 15, 20].map((count) => <option key={count} value={count}>{count}</option>)}</select><label className="activity-web-toggle"><input checked={searchWeb} onChange={(event) => setSearchWeb(event.target.checked)} type="checkbox" /> Search the web for relevant context and sources</label></div>
          <button className="auth-submit summary-button" disabled={creatingActivity || selectedIds.length === 0} onClick={() => void createActivity()} type="button">{creatingActivity ? "Creating activity…" : `Create ${activityType === "mock-exam" ? "mock exam" : activityType === "flashcards" ? "flashcards" : activityType}`}</button>
          <p className="ai-data-notice">Selected notes are sent to Gemini. Web search is optional and adds current public sources when available.</p>
          {activity && <article className="activity-result"><div className="activity-result-heading"><div><span className="card-kicker">YOUR ACTIVITY</span><h3>{activity.title}</h3></div><button className="secondary-action" onClick={() => window.print()} type="button">Print / save PDF</button></div><p className="activity-intro">{activity.intro}</p><ol className="activity-question-list">{activity.items.map((item, index) => <li className="activity-question" key={`${index}-${item.prompt}`}><strong>{item.prompt}</strong>{item.options?.length ? <ul className="activity-options">{item.options.map((option, optionIndex) => <li key={`${optionIndex}-${option}`}>{option}</li>)}</ul> : null}<button className="activity-reveal" onClick={() => setRevealedAnswers((current) => current.includes(index) ? current.filter((number) => number !== index) : [...current, index])} type="button">{revealedAnswers.includes(index) ? "Hide answer" : activityType === "flashcards" ? "Flip card" : "Show answer"}</button>{revealedAnswers.includes(index) && <div className="activity-answer"><strong>Answer</strong><p>{item.answer}</p>{item.explanation && <p>{item.explanation}</p>}</div>}</li>)}</ol>{activity.resources.length > 0 && <section className="activity-sources"><h4>Sources and further reading</h4><ul>{activity.resources.map((resource, index) => <li key={`${index}-${resource.url}`}><a href={resource.url} rel="noreferrer" target="_blank">{resource.title}</a><p>{resource.reason}</p></li>)}</ul></section>}</article>}
        </div>
      </div>
        : activeTab === "meetings" ? <MeetingsPanel focusMeetingId={focusedMeetingId} workspaceId={workspace.id} />
        : activeTab === "tasks" ? <TasksPanel focusTaskId={focusedTaskId} workspaceId={workspace.id} />
        : activeTab === "calendar" ? <CalendarPanel workspaceId={workspace.id} onOpenTask={(taskId) => { setFocusedTaskId(taskId); setActiveTab("tasks"); }} onOpenMeeting={(meetingId) => { setFocusedMeetingId(meetingId); setActiveTab("meetings"); }} />
        : <div className="notes-layout">
        <aside className="notes-library" aria-label="Saved notes">
          <div className="notes-library-heading">
            <div><span className="card-kicker">YOUR LIBRARY</span><h2>Saved notes</h2></div>
            <button className="new-note-button" onClick={startNewNote} type="button">+ New</button>
          </div>
          <p className="notes-library-hint">Select notes to include in a summary.</p>
          {notes.length === 0 ? <p className="workspace-empty">Your saved notes will appear here.</p> : (
            <div className="saved-note-list">
              {notes.map((note) => (
                <article className={`saved-note ${editingId === note.id ? "selected-note" : ""}`} key={note.id}>
                  <label className="note-select" title={`Use ${note.title} in a summary`}>
                    <input
                      checked={selectedIds.includes(note.id)}
                      disabled={!selectedIds.includes(note.id) && selectedIds.length >= 8}
                      onChange={() => toggleSelected(note.id)}
                      type="checkbox"
                    />
                    <span className="visually-hidden">Use {note.title} in a summary</span>
                  </label>
                  <button className="saved-note-open" onClick={() => editNote(note)} type="button">
                    <strong>{note.title}</strong><span>{sourceLabel(note)}</span>
                  </button>
                  <button aria-label={`Delete ${note.title}`} className="note-delete" onClick={() => { setDeleteError(""); setNoteToDelete(note); }} type="button">×</button>
                </article>
              ))}
            </div>
          )}
          <p className="selection-count">{selectedIds.length} of 8 selected</p>
        </aside>

        <div className="feature-panel">
          {error && <p className="form-message form-error" role="alert">{error}</p>}
          {message && <p className="form-message form-success" role="status">{message}</p>}

          {activeTab === "notes" ? (
            <div role="tabpanel" aria-label="Notes">
              <div className="feature-panel-heading">
                <div><h2>{editingId ? "Edit note" : "Write a note"}</h2><p>Keep rough notes as they are, or tidy the spacing when you are ready.</p></div>
                <label className={`upload-button ${extracting ? "disabled" : ""}`}>
                  {extracting ? "Reading files…" : "Upload PDF or images"}
                  <input accept=".pdf,.png,.jpg,.jpeg,.tif,.tiff,.bmp,application/pdf,image/png,image/jpeg,image/tiff,image/bmp" disabled={extracting} multiple onChange={(event) => void uploadDocuments(event)} type="file" />
                </label>
              </div>
              <p className="upload-limit">Up to 10 files · 15 MB each · 60 MB total. PDFs include text from all pages; image text is read with OCR. Rough layouts can be made readable with Gemini after import.</p>
              <section className="voice-note-tool" aria-labelledby="voice-note-title">
                <div><h3 id="voice-note-title">Voice note transcriber</h3><p>Record a lecture or meeting, or choose an audio file. The transcript is saved as a note in this workspace.</p></div>
                <div className="voice-note-actions">
                  {recording ? (
                    <button className="secondary-action recording-action" onClick={stopVoiceRecording} type="button">Stop recording</button>
                  ) : (
                    <button className="secondary-action" disabled={transcribing || extracting} onClick={() => void startVoiceRecording()} type="button">Record voice note</button>
                  )}
                  <label className={`upload-button ${(transcribing || recording) ? "disabled" : ""}`}>
                    Choose audio file
                    <input accept="audio/*,.m4a,.mp3,.wav,.webm,.ogg,.flac,.aac" disabled={transcribing || recording} onChange={(event) => { const [file] = Array.from(event.target.files ?? []); event.target.value = ""; if (file) setVoiceFile(file); }} type="file" />
                  </label>
                </div>
                {recording && <p className="recording-status" role="status">Recording… Select Stop recording when finished.</p>}
                {voiceFile && !recording && <div className="voice-file-row"><span>{voiceFile.name}</span><button className="auth-submit" disabled={transcribing} onClick={() => void transcribeVoiceNote(voiceFile)} type="button">{transcribing ? "Transcribing…" : "Transcribe and save"}</button></div>}
                <p className="editor-footnote">Audio is sent to Gemini for transcription. Keep recordings under 20 MB. Microphone recording needs browser permission.</p>
              </section>
              <form className="note-editor" onSubmit={saveNote}>
                <label htmlFor="note-title">Note title</label>
                <input id="note-title" maxLength={120} onChange={(event) => setDraftTitle(event.target.value)} placeholder="e.g. Biology lecture notes" required value={draftTitle} />
                {draftFileName && <p className="source-file-label">Imported from {draftFileName}</p>}
                <label htmlFor="note-content">Your notes</label>
                <textarea id="note-content" maxLength={100000} onChange={(event) => setDraftContent(event.target.value)} placeholder="Type or paste any kind of notes here…" rows={15} required value={draftContent} />
                <div className="note-editor-actions">
                  <button className="secondary-action" disabled={saving || !draftContent.trim()} onClick={() => void tidyNotes()} type="button">Tidy formatting</button>
                  <button className="secondary-action" disabled={saving || !draftContent.trim()} onClick={() => void makeReadable()} type="button">Make readable with Gemini</button>
                  <button className="auth-submit" disabled={saving} type="submit">{saving ? "Saving…" : editingId ? "Save changes" : "Save note"}</button>
                </div>
                <p className="editor-footnote">Tidy formatting only changes spacing. Gemini can complete clear fragments and marks uncertain additions for review. Your saved note changes only when you choose Save.</p>
              </form>
            </div>
          ) : (
            <div role="tabpanel" aria-label="Summary">
              <div className="feature-panel-heading">
                <div><h2>Study with your notes</h2><p>Choose up to eight saved notes for an AI summary, added topic context, and recommended resources.</p></div>
              </div>
              <div className="summary-selection">
                <strong>{selectedIds.length ? `${selectedIds.length} note${selectedIds.length === 1 ? "" : "s"} selected` : "No notes selected"}</strong>
                <span>Choose notes using the checkboxes in your library.</span>
              </div>
              <button className="auth-submit summary-button" disabled={summarizing || selectedIds.length === 0} onClick={() => void createSummary()} type="button">
                {summarizing ? "Making summary…" : "Create summary"}
              </button>
              <p className="ai-data-notice">Selected notes are sent to Gemini. On Google’s free tier, submitted content may be used to improve Google products. Resource suggestions are not live web searches and links are not verified in real time.</p>
              {latestSummary && (
                <article className="summary-result">
                  <div className="summary-result-heading"><div><span className="card-kicker">SAVED NOTE</span><h3>{latestSummary.title}</h3></div><button className="secondary-action" onClick={() => editNote(latestSummary)} type="button">Edit summary</button></div>
                  {summaryDetails ? (
                    <>
                      <section><h4>Summary</h4><p>{summaryDetails.summary}</p></section>
                      <section><h4>More context</h4><p>{summaryDetails.additionalContext}</p></section>
                      {summaryDetails.resources.length > 0 && <section><h4>Recommended resources</h4><ul className="recommended-resources">{summaryDetails.resources.map((resource, index) => <li key={`${resource.title}-${index}`}><strong>{resource.title}</strong> <span>({resource.kind})</span><p>{resource.reason}</p>{/^https?:\/\//i.test(resource.url) && <a href={resource.url} rel="noreferrer" target="_blank">Open resource</a>}</li>)}</ul></section>}
                    </>
                  ) : <pre>{latestSummary.content}</pre>}
                </article>
              )}
            </div>
          )}
        </div>
      </div>}
      {noteToDelete && (
        <DeleteNoteDialog
          error={deleteError}
          noteTitle={noteToDelete.title}
          onCancel={() => setNoteToDelete(null)}
          onConfirm={() => void confirmDeleteNote()}
          pending={deletingNote}
        />
      )}
    </section>
  );
}
