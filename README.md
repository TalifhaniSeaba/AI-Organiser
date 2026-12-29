# Focus Flow

Focus Flow is a personal organiser for school and work. A signed-in user can keep separate workspaces for each mode and manage notes, tasks, calendar items, and meetings. School workspaces also include AI-generated study activities based on selected notes.

## What the app does

- **Accounts:** sign up, log in, update profile details, change password, select a theme, contact support, and log out. Supabase Auth manages identity and passwords.
- **Workspaces:** create named School and Work workspaces. Each mode keeps at least one workspace, and deleting a workspace cascades to its saved data.
- **Notes:** write and edit notes, import PDFs and images, and transcribe voice recordings. PDF/image extraction depends on Poppler and Tesseract being installed in the API environment.
- **Study tools:** create a summary from selected notes; School Mode can create quizzes, exercises, flashcards, or mock exam questions. Activities can optionally use Gemini Google Search grounding when supported by the configured model and API quota. Generated activities are currently held in the page and can be printed; they are not saved as workspace records.
- **Tasks and calendar:** track due dates, priority, progress, instructions, and completion. The calendar includes task dates and a recurring weekly timetable. Deadline reminders can be emailed when SMTP is configured.
- **Meetings:** Work Mode can keep meeting details and minutes, create a Google Calendar event link, and ask Gemini for a summary and action items.

## Repository map

```text
apps/web/                 Next.js application (App Router, React, TypeScript)
  src/app/                Routes: landing, auth, workspace picker, workspace, settings
  src/components/         Interactive workspace and settings UI
  src/lib/supabase/       Supabase browser/server clients and session proxy
  tests/e2e/              Playwright browser tests
apps/api/                 ASP.NET Core API (.NET 10)
  Program.cs              HTTP endpoints and request validation
  WorkspaceStore.cs       User-scoped Supabase PostgREST access
  GeminiNotesAssistant.cs Gemini text, audio, and study activity calls
  DocumentTextExtractor.cs PDF/image text extraction
  TaskReminderWorker.cs   Periodic email reminder worker
apps/api-tests/           xUnit API tests
supabase/schema.sql       Current database schema and row-level security
supabase/migrations/      Incremental schema changes for deployed projects
docs/                     Product, architecture, testing, and brand documentation
docker-compose.yml        Local/development service orchestration
```

## Architecture and data

The browser app is the user interface. Supabase Auth handles sign-in and the browser obtains a Supabase access token. The browser sends that token to the ASP.NET API for workspace data requests. The API forwards user-scoped requests to Supabase PostgREST; PostgreSQL row-level security (RLS) restricts records to their owner. The API calls Gemini for AI features and runs local extraction tools for PDFs and images.

See the [architecture diagram](docs/architecture.md) for the Mermaid context, request-flow, and data-ownership views.

Settings profile changes go through Supabase Auth directly. Theme choice is stored in browser local storage. See the [architecture diagram](docs/architecture.md) and [Software Architecture Specification](docs/SAS.md) for the detailed boundaries and flows.

## Requirements

- Node.js 22.18 or later and npm
- .NET 10 SDK
- A Supabase project with Auth enabled
- Optional: a Gemini API key for AI features
- Optional for local PDF/image extraction: Poppler (`pdfinfo`, `pdftotext`, `pdftoppm`) and Tesseract OCR with the English language pack
- Optional for email reminders: SMTP credentials and a sender address
- Optional alternative: Docker and Docker Compose

## Configure environment

This repository does not include tracked environment templates. Create the files below locally and do not commit them.

### Web app: `apps/web/.env.local`

```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=YOUR_SUPABASE_PUBLISHABLE_KEY
NEXT_PUBLIC_API_BASE_URL=http://localhost:8080
NEXT_PUBLIC_SUPPORT_EMAIL=u23657350@tuks.co.za
```

`NEXT_PUBLIC_API_BASE_URL` can be omitted for the local default. `NEXT_PUBLIC_SUPPORT_EMAIL` can be changed to the address shown by Settings → Contact us.

### API: repository-root `.env`

```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=YOUR_SUPABASE_PUBLISHABLE_KEY
GEMINI_API_KEY=
GEMINI_MODELS=gemini-4-hydrogen,gemini-3.5-flash-lite
SUPABASE_SERVICE_ROLE_KEY=
EMAIL_SMTP_HOST=
EMAIL_SMTP_PORT=587
EMAIL_SMTP_USERNAME=
EMAIL_SMTP_PASSWORD=
EMAIL_FROM=
EMAIL_ENABLE_SSL=true
EMAIL_TIME_ZONE_ID=Africa/Johannesburg
```

Only the API reads the root `.env` file. Keep `SUPABASE_SERVICE_ROLE_KEY`, SMTP credentials, and `GEMINI_API_KEY` on the API side; never expose them through a `NEXT_PUBLIC_` variable. The web publishable key is intended to be public and is still constrained by Supabase RLS.

## Database setup

1. Create a Supabase project and enable the authentication methods you intend to use.
2. Run [`supabase/schema.sql`](supabase/schema.sql) in the Supabase SQL Editor for a new database. It creates the current tables, ownership policies, triggers, and default workspaces for existing users.
3. For an existing deployment, apply the relevant files under [`supabase/migrations/`](supabase/migrations/) in chronological order. Do not run an old migration in place of the current schema unless its instructions apply to that database state.
4. In Supabase Auth URL Configuration, set the local Site URL to `http://localhost:3000` and allow `http://localhost:3000/auth/callback` as a redirect URL.

Current tables include profiles, mode progress, workspaces, notes, tasks, schedule items, and meetings. Row-level security is enabled for user-owned data. Workspace deletion cascades to its records, while a database trigger protects the last workspace in each mode.

## Run locally

Start the API from the repository root:

```sh
dotnet run --project apps/api/AIOrganiser.Api.csproj
```

Then start the web app in another terminal:

```sh
cd apps/web
npm ci
npm run dev
```

Open <http://localhost:3000>. The API health endpoint is <http://localhost:8080/health>. Its response reports whether Supabase and Gemini are configured and which document tools are missing. Restart the API after changing its environment values.

On Ubuntu or WSL, local PDF/image support can be installed with:

```sh
sudo apt update
sudo apt install -y poppler-utils tesseract-ocr tesseract-ocr-eng
```

## Run with Docker Compose

After creating the root `.env` with the needed values:

```sh
docker compose up --build
```

The web app is available at <http://localhost:3000>, and the API at <http://localhost:8080>. The API container includes Poppler and Tesseract. Compose passes web build-time Supabase and API URL values through Docker build arguments; rebuild the web image after changing those values.

## API overview

All `/api` data endpoints require an `Authorization: Bearer <Supabase access token>` header. The API validates request shape and forwards user-scoped database calls to Supabase.

| Area | Routes |
| --- | --- |
| Health | `GET /health` |
| Workspaces | `GET/POST /api/workspaces`, `GET/DELETE /api/workspaces/{id}`, `PATCH /api/workspaces/{id}/progress` |
| Notes | `GET/POST /api/workspaces/{id}/notes`, `PATCH/DELETE /api/notes/{id}` |
| AI study tools | `POST /api/workspaces/{id}/summaries`, `POST /api/workspaces/{id}/activities`, `POST /api/notes/make-readable` |
| Notes utilities | `POST /api/notes/tidy`, `POST /api/documents/extract`, `POST /api/voice-notes/transcribe` |
| Tasks | `GET/POST /api/workspaces/{id}/tasks`, `PATCH/DELETE /api/tasks/{id}` |
| Weekly schedule | `GET/POST /api/workspaces/{id}/schedule`, `PATCH/DELETE /api/schedule/{id}` |
| Meetings | `GET/POST /api/workspaces/{id}/meetings`, `PATCH/DELETE /api/meetings/{id}`, `POST /api/meetings/{id}/analyze` |

## Testing and quality checks

The project CI runs frontend dependency audit, ESLint, Vitest, Next.js production build, Playwright, backend formatting verification and xUnit tests, Semgrep, Gitleaks, and a Docker Compose smoke check. See the [Testing Policy](docs/testing-policy.md) for the test expectations and known coverage gaps.

Useful local commands:

```sh
# Frontend, from apps/web
npm run lint
npm run test:unit
npm run build
npx playwright install chromium
npm run test:e2e

# Backend, from repository root
dotnet restore apps/api-tests/AIOrganiser.Api.Tests.csproj
dotnet format apps/api-tests/AIOrganiser.Api.Tests.csproj --verify-no-changes
dotnet test apps/api-tests/AIOrganiser.Api.Tests.csproj --configuration Release
```

## Documentation

- [Software Architecture Specification (SAS)](docs/SAS.md) — system structure, decisions, and operational boundaries.
- [Software Requirements Specification (SRS)](docs/SRS.md) — user-facing and quality requirements.
- [Testing Policy](docs/testing-policy.md) — test levels, CI gates, and coverage expectations.
- [Brand Style Guide](docs/brand-style-guide.md) — visual tokens, components, tone, and accessibility guidance.
- [Architecture Diagram](docs/architecture.md) — Mermaid diagrams for service boundaries and request/data flows.

## Product status and known limits

- Generated activities are not persisted after leaving or reloading the workspace page. Users can print or save them as a PDF from the browser.
- Gemini availability, model access, search grounding, and request limits depend on the configured Google project and model. AI-generated content should be reviewed before relying on it.
- Task reminder delivery needs valid service-role and SMTP configuration. The worker checks every ten minutes and sends reminders for tasks due in two days.
- Browser account operations (profile/email/password) require a valid Supabase session. Email changes may require confirmation according to the Supabase Auth project settings.
