# Software Architecture Specification (SAS)

## 1. Purpose

This document describes the current Focus Flow implementation: its runtime parts, data ownership, major request paths, deployment shape, and security boundaries. It is an architecture record, not a promise that every product direction is already implemented.

## 2. Scope and users

Focus Flow serves an authenticated individual who uses a School mode, a Work mode, or both. Each account can have multiple named workspaces per mode, but the database prevents deleting the final workspace in either mode. The web app is the user interface; Supabase provides identity and PostgreSQL; the ASP.NET Core API owns application data endpoints and AI/document integrations.

## 3. System context

The browser communicates with two trusted services:

1. **Supabase Auth** for signup, login, email confirmation, profile metadata, password updates, and session refresh.
2. **ASP.NET Core API** for workspaces, notes, tasks, weekly schedule, meetings, document extraction, AI summaries, and study activities.

The API uses the user's bearer token for PostgREST calls so database RLS applies to the user. The API also holds server-side integrations: Gemini credentials, optional service-role access used by the reminder worker, SMTP configuration, and local document utilities.

## 4. Runtime components

### 4.1 Web application

- Next.js 16 App Router, React 19, TypeScript.
- Server routes check Supabase authentication before rendering protected workspace and settings pages.
- Client components handle interactive forms, workspace tabs, file upload, audio recording, theme preference, and API requests.
- Supabase browser client is initialized from public URL and publishable-key variables.
- Theme preference is stored in `localStorage`; profile and password edits call Supabase Auth directly.
- API calls use `NEXT_PUBLIC_API_BASE_URL`, defaulting to `http://localhost:8080`.

### 4.2 ASP.NET Core API

- .NET 10 minimal API hosted on port 8080 by default.
- `Program.cs` defines endpoints, validates input, checks bearer-token presence, and forwards Supabase responses.
- `WorkspaceStore` encapsulates calls to Supabase PostgREST. It forwards the user's token and the Supabase publishable key.
- `GeminiNotesAssistant` performs AI prompts and transcription. Gemini requests have a three-minute `HttpClient` timeout and translate timeouts and provider failures into API problems.
- `DocumentTextExtractor` uses Poppler and Tesseract executables on the API host/container.
- `TaskReminderWorker` checks due tasks every ten minutes and sends email through configured SMTP.

### 4.3 Supabase

Supabase Auth owns account identity. PostgreSQL stores profiles, mode progress, workspaces, notes, tasks, schedule items, and meetings. RLS policies scope user data by `auth.uid()`. Workspace-owned tables also check that their parent workspace belongs to the same user. The API does not use its service-role key for ordinary user CRUD.

### 4.4 External systems

- **Google Gemini API:** summaries, note rewriting, voice transcription, meeting analysis, and activities. Optional Google Search grounding is requested for activities when the user enables it, subject to model support and project quota.
- **SMTP server:** optional task deadline reminders.
- **Google Calendar:** the client builds a Calendar template link for a meeting; no Google Calendar OAuth integration is present.
- **Google Meet:** a meeting can store a Meet URL; the UI also links to start a new Meet.

## 5. Data model

| Entity | Purpose | Ownership and important rules |
| --- | --- | --- |
| `profiles` | Account display name | `id` references `auth.users`; own-row RLS. |
| `mode_progress` | JSON progress by mode | Keyed by user and mode; own-row RLS. |
| `workspaces` | School or Work collection | Owner, mode, name (1–80 chars), progress JSON. At least one per mode is preserved. |
| `workspace_notes` | Text and imported notes | Workspace and user ownership; title up to 120 chars, content up to 100,000 chars, source metadata. |
| `workspace_tasks` | Deadline work | Task details, action items, issued/deadline dates, priority, progress, completion, recipient email, reminder marker. |
| `workspace_schedule_items` | Recurring weekly calendar entries | Weekday, start/end, optional details and location; end must be after start. |
| `workspace_meetings` | Work meeting details and analysis | Attendees, time, Meet URL, agenda/minutes, summary and action items. |

The schema source of truth for a new project is `supabase/schema.sql`; migrations are for incremental changes to an existing database. Generated study activities are currently in client state and are not represented by a persistent table.

## 6. Key request flows

### 6.1 User-owned data read/write

1. The browser obtains a Supabase access token from its session.
2. The browser sends an API request with a bearer token.
3. The API validates token presence and input bounds.
4. `WorkspaceStore` forwards the token to Supabase PostgREST.
5. Supabase validates the token and RLS decides whether the row is visible or writable.
6. The API returns the database response to the browser.

### 6.2 AI activity generation

1. The user selects one to eight notes and an activity kind/count.
2. The API fetches those notes through the authenticated PostgREST path.
3. The API sends note text and generation instructions to Gemini. If enabled, the request includes Google Search grounding.
4. The API validates and normalizes the generated result and returns it to the browser.
5. The browser displays questions/cards, reveals answers on demand, and supports browser print/PDF.
6. The activity is not persisted in Supabase.

### 6.3 Document and voice notes

- Document uploads are authenticated and workspace-checked before extraction. Batches allow up to ten files, 15 MB per file, 60 MB total; API/Kestrel request maximum is 65 MB. PDFs use Poppler, image/OCR uses Tesseract. The web client then saves extracted content through the notes API.
- Voice upload/recording is capped at 20 MB and transcribed by Gemini. The returned transcript is saved as a note by the web client.

### 6.4 Task reminders

The background worker runs on a ten-minute loop. When Supabase service-role credentials and SMTP settings are available, it queries incomplete tasks due two days from the configured local date, sends an email to each task's stored recipient, then sets `reminder_sent_at`.

## 7. Deployment view

Docker Compose runs a web container and API container. The web image is built with public Supabase and API URL values. The API image contains runtime Poppler/Tesseract packages. In local development, Next.js uses `apps/web/.env.local`; the API loads a repository-root `.env` and maps documented environment aliases to .NET configuration keys.

Production should provide the same public browser configuration and private API settings through its deployment secret/configuration service. CORS `AllowedOrigins` must name the deployed web origin. The health endpoint exposes configuration booleans and missing document-tool names; it does not expose secrets.

## 8. Security and privacy boundaries

- Never place Gemini, SMTP, or Supabase service-role keys in browser-visible variables.
- Keep Supabase RLS enabled; API bearer checks alone are not the data-authorization boundary.
- Keep `AllowedOrigins` scoped to trusted web origins.
- AI prompts include selected user content; Gemini's applicable project/data terms and quota settings therefore matter.
- Uploaded audio is sent to Gemini for transcription. Activity/summary inputs are sent to Gemini for generation. Review provider settings before sending sensitive data.
- Upload endpoints validate extension/type, size, and workspace ownership; extracted text is saved only after the user-side save request.
- Generated AI responses are not guaranteed correct. Users should review them.

## 9. Architecture constraints and known gaps

- AI provider access and Search grounding can fail due to timeouts, model availability, provider quotas, or project permissions.
- Study activities are not saved across navigation/reload.
- Settings contact support address is configured in the web page, with environment override available.
- Email reminders depend on an SMTP service and a service-role key; they are optional.
- `GET /health` is a service check, not an authenticated user-data endpoint.
- The deployed Supabase schema must be kept in sync with the API's record fields and migration history.

## 10. Architecture decisions

| Decision | Reason |
| --- | --- |
| Supabase Auth plus RLS | Managed identity and database-level tenant isolation for user-owned records. |
| ASP.NET API as application backend | Centralizes validation, AI credentials, file processing, and reminder work outside the browser. |
| Supabase PostgREST with forwarded user token | Applies the signed-in user's RLS context to API-mediated CRUD. |
| Workspace-scoped feature records | Keeps school/work and named workspaces separate and makes workspace deletion cascade predictable. |
| Browser-local theme preference | Appearance choice is device-specific and does not require account/database state. |

