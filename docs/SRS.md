# Software Requirements Specification (SRS)

## 1. Purpose

This document defines the user-facing behavior and quality requirements for the current Focus Flow product. It distinguishes implemented behavior from non-functional expectations. “Must” requirements are intended to be testable.

## 2. Product scope

Focus Flow is a browser-based organiser with School and Work modes. Users organize information in named workspaces. The app provides account management, notes, task planning, calendar/schedule views, meetings in Work Mode, and AI-assisted study/work actions.

## 3. User classes

- **Signed-out visitor:** can view the landing page, sign in, or create an account.
- **Signed-in user:** can access only their workspaces and account settings.
- **Operator/deployer:** configures Supabase, Gemini, email, CORS, and document tools; reviews CI and deployment health.

## 4. Functional requirements

### Identity and settings

- **FR-AUTH-01:** The system shall support account registration and password-based login through Supabase Auth.
- **FR-AUTH-02:** The system shall require a signed-in user for workspace and settings pages.
- **FR-SET-01:** A user shall be able to update the full name stored in Supabase Auth metadata.
- **FR-SET-02:** A user shall be able to request an email-address change; the UI shall explain that provider confirmation may be required.
- **FR-SET-03:** A user shall be able to set a new password through Supabase Auth.
- **FR-SET-04:** A user shall be able to choose Light, Dark, or device-based theme. The choice shall persist on that browser/device.
- **FR-SET-05:** A user shall be able to open a support email composer and log out.

### Modes and workspaces

- **FR-WS-01:** The system shall provide School and Work modes.
- **FR-WS-02:** A signed-in user shall be able to create, list, open, and delete named workspaces in each mode.
- **FR-WS-03:** The system shall preserve at least one workspace per mode.
- **FR-WS-04:** Deleting a workspace shall delete its dependent workspace-scoped data through database cascade behavior.
- **FR-WS-05:** Workspace reads and writes shall be restricted to the authenticated owner.

### Notes and study actions

- **FR-NOTE-01:** A user shall be able to create, edit, list, and delete a note in a workspace.
- **FR-NOTE-02:** A note shall contain a title (1–120 characters), content (1–100,000 characters), and source metadata.
- **FR-NOTE-03:** The system shall accept up to ten PDF/image files per extraction request, 15 MB each and 60 MB total.
- **FR-NOTE-04:** The system shall transcribe supported audio files of up to 20 MB and allow the transcript to be saved as a note.
- **FR-NOTE-05:** The user shall be able to tidy note spacing without AI and request an AI-readable rewrite.
- **FR-AI-01:** The user shall be able to choose one to eight notes to generate a summary, added context, and resource recommendations; the resulting summary shall be saved as a note.
- **FR-AI-02:** In School Mode, the user shall be able to choose quiz, exercise, flashcard, or mock exam, select one to eight notes, choose an item count from the offered presets (currently 5, 8, 10, 15, or 20), and generate an activity. The API shall reject counts outside 1–20.
- **FR-AI-03:** Activity answers shall be hidden until the user reveals them; the user shall be able to print the generated activity.
- **FR-AI-04:** The user shall be able to optionally request web-grounded context for an activity. Returned source links shall be displayed when present.
- **FR-AI-05:** The system shall present provider failure and timeout errors as actionable messages.
- **FR-AI-06:** Generated activities are not persisted and may be lost after navigation or reload.

### Tasks, calendar, and meetings

- **FR-TASK-01:** A user shall be able to create, edit, complete, and delete workspace tasks.
- **FR-TASK-02:** A task shall support title, details, instructions, deadline, priority, progress, and completion state.
- **FR-TASK-03:** The calendar shall show task deadlines and allow a task to be opened from its calendar item.
- **FR-SCHED-01:** A user shall be able to create, edit, and delete recurring weekly schedule entries with weekday, start/end, title, details, and location.
- **FR-MEET-01:** Work Mode shall allow users to create, edit, list, and delete meeting records.
- **FR-MEET-02:** A meeting shall hold title, participants, time, Meet URL, agenda, and minutes.
- **FR-MEET-03:** A user shall be able to ask Gemini to summarize meeting minutes and extract action items.
- **FR-REM-01:** When SMTP and service-role configuration is present, the API shall email a reminder two days before an incomplete task deadline and mark it sent.

## 5. External interface requirements

- Web UI: responsive browser interface served by Next.js, with semantic form labels, tab controls, status/error messages, and confirmation dialogs for destructive deletion.
- Web-to-API: JSON or multipart requests to the configured API base URL; API data requests use a Supabase access token in the Authorization bearer header.
- API-to-Supabase: HTTPS Auth/PostgREST requests using the public project key and user bearer token; reminder worker uses a server-only service-role key.
- API-to-Gemini: HTTPS generate-content requests; audio is sent as inline data for transcription.
- Email: SMTP over configured host/port/TLS settings.
- Files: PDF and raster image uploads; audio formats supported by the transcription endpoint.

## 6. Non-functional requirements

- **NFR-SEC-01:** User data shall be isolated by Supabase RLS. Browser-visible code shall not contain service-role, SMTP, or Gemini secrets.
- **NFR-SEC-02:** Protected pages shall redirect unauthenticated users to login; API data routes shall reject missing bearer tokens.
- **NFR-SEC-03:** File and text inputs shall have explicit limits and validation.
- **NFR-PRIV-01:** The UI/docs shall identify when notes or recordings are sent to Gemini and users should not submit content they are not permitted to share.
- **NFR-UX-01:** Workspace and settings controls shall work on narrow/mobile layouts as well as desktop.
- **NFR-UX-02:** Loading, success, and error states shall be communicated for asynchronous actions.
- **NFR-REL-01:** Provider timeouts, rate limits, unavailable models, and missing tools shall return a user-readable failure rather than silently claiming success.
- **NFR-OPS-01:** `/health` shall expose service status and configuration/tool availability without exposing credentials.
- **NFR-MAINT-01:** Database changes shall be represented by SQL migrations and reflected in the canonical schema.
- **NFR-COMPAT-01:** The supported build baseline is Node.js 22.18+ and .NET 10.

## 7. Data validation and limits

The API and database enforce bounds for names, note content, task details, meeting text, schedule fields, upload size, and activity selection. The API is the first validation layer for browser requests; database checks and RLS remain the final data integrity and ownership boundaries.

## 8. Acceptance criteria

A release candidate meets this specification when:

1. A new or existing user can sign in and access only owned workspaces.
2. Workspace, notes, task, schedule, and meeting operations succeed for valid requests and reject invalid/foreign-owned data.
3. AI tools show useful output when provider credentials/quota are available and clear failure states when they are not.
4. User data remains protected by RLS and secrets are not shipped to the browser.
5. Theme, account settings, and responsive navigation remain usable.
6. CI checks pass, and the product status/known gaps in the README match current behavior.

## 9. Out of scope / current limitations

- Persisted activity library, collaborative workspaces, calendar provider synchronization, in-app messaging, and account deletion are not currently implemented.
- AI output is assistive and requires user review.
- Support email is a mailto action rather than a ticketing system.

