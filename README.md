# Focus Flow

Focus Flow is a web application organized around School and Work modes, with named workspaces and separate saved progress in each.

## Repository layout

```text
apps/
  api/       ASP.NET Core API (.NET 10)
  web/       Next.js app (TypeScript, React)
docker-compose.yml
.github/workflows/ci.yml
```

## Run with Docker

Requirements: Docker with Compose.

```sh
cp .env.example .env
# Edit .env with your Supabase URL and publishable key
docker compose up --build
```

The web app is at <http://localhost:3000> and the API health endpoint is at <http://localhost:8080/health>.

## Run locally

Requirements: Node.js 22.18+, npm, and the .NET 10 SDK.

```sh
cd apps/web
cp .env.example .env.local
# Fill in the Supabase URL and publishable key in .env.local
npm ci
npm run dev
```

In a second terminal:

```sh
# Run this from the repository root. The API reads Supabase and Gemini settings from .env.
dotnet run --project apps/api/AIOrganiser.Api.csproj
```

The API starts at <http://localhost:8080>, matching the web app’s API URL. It allows local browser requests from `http://localhost:3000`. Set `AllowedOrigins` to a comma-separated list of frontend origins when deploying.

## Supabase setup

1. Create a Supabase project and run [`supabase/schema.sql`](supabase/schema.sql) in its SQL Editor. Re-running the script adds the workspace and saved notes tables and provisions default workspaces for existing users. New users get “My School” and “My Work” workspaces. Supabase Auth owns passwords and identities.
2. For local Next.js development, copy `apps/web/.env.example` to `apps/web/.env.local` once, then fill in the project URL and publishable key. Next.js loads this file every time `npm run dev` starts. For Docker Compose and the local ASP.NET Core API, copy the root `.env.example` to `.env` once and fill in your settings; the API loads this file on startup. Do not put a secret/service-role key in the web app.
3. In Supabase Authentication URL Configuration, set the local Site URL to `http://localhost:3000` and add `http://localhost:3000/auth/callback` to the redirect URL allowlist.
4. Keep email confirmation enabled if you want users to verify their address before they enter the app.

The login and signup forms use Supabase Auth for identity. Supabase is the hosted identity provider and PostgreSQL database; **ASP.NET Core remains the application backend/API**. The web client sends its Supabase access token to the C# API, which forwards user-scoped database requests to Supabase PostgREST; PostgREST validates the token and the database RLS policies restrict each request to the signed-in user. In each mode, users can create and name multiple workspaces, open saved workspaces, and delete them while at least one workspace remains in that mode. Workspace progress remains in its `progress` JSON; saved notes and tasks use separate workspace-scoped tables. The ASP.NET Core API owns these workspace, notes, and task endpoints; Next.js does not implement backend server actions.

## Notes

Each School or Work workspace has its own saved notes library. Notes can be typed, pasted, imported from PDFs or images, or created from voice recordings. The voice note transcriber can record from the browser microphone or accept WebM, MP3, WAV, M4A, MP4, OGG, FLAC, and AAC files up to 20 MB. Gemini transcribes the audio and saves the transcript in the current workspace as an editable note. Audio is sent to Gemini and is not retained by the app. Poppler extracts PDF text from every page; scanned PDF pages and images use Tesseract OCR. Document uploads accept up to 10 files at once, with a 15 MB limit per file and a 60 MB combined limit. Notes can be edited, tidied, selected with other notes for a summary, or deleted. Gemini creates an AI summary, adds topic context, and recommends related books and websites; it can also rewrite rough notes into readable sentences.

## Tasks and deadline reminders

Each workspace has a Tasks tab for creating, editing, completing, and deleting tasks. Tasks include an issued date, deadline, priority (low, medium, high, or urgent), progress, details, and instructions. Tasks are listed by priority and then deadline. The Calendar tab shows monthly task deadlines in priority colors; hovering or focusing a task previews its details, and selecting it opens that task in the Tasks tab. Calendar also has a saved weekly timetable maker for classes, shifts, and recurring activities. The app shows an in-app alert when a task is two days from its deadline. The API also emails the address on the user's Supabase account two days before the deadline. Apply [`supabase/migrations/20261228_add_workspace_tasks.sql`](supabase/migrations/20261228_add_workspace_tasks.sql) to create the Tasks table. If that migration was already applied, apply [`supabase/migrations/20261228_add_task_priority.sql`](supabase/migrations/20261228_add_task_priority.sql) to add priority to existing task records (they default to Medium). Apply [`supabase/migrations/20261228_add_workspace_schedule.sql`](supabase/migrations/20261228_add_workspace_schedule.sql) to create the saved timetable table.

Email reminders require these API environment values: `SUPABASE_SERVICE_ROLE_KEY`, `EMAIL_SMTP_HOST`, and `EMAIL_FROM`. SMTP authentication can be set with `EMAIL_SMTP_USERNAME` and `EMAIL_SMTP_PASSWORD`; `EMAIL_SMTP_PORT` defaults to 587, `EMAIL_ENABLE_SSL` defaults to true, and `EMAIL_TIME_ZONE_ID` defaults to `Africa/Johannesburg`. The service role key must stay on the API server and must never use a `NEXT_PUBLIC_` variable. The API checks for due reminders every ten minutes.

## Gemini setup

1. Open [Google AI Studio API keys](https://aistudio.google.com/api-keys), sign in, and create an API key for the Gemini API.
2. Copy `.env.example` to `.env` and paste the key into `GEMINI_API_KEY`. Keep this key on the API server; do not put it in a `NEXT_PUBLIC_` variable or commit `.env`.
3. Restart the API after changing `.env`. The API reads the root file automatically at startup.

The app tries `gemini-4-hydrogen` first, then `gemini-3.5-flash-lite` if the first model is unavailable or rate-limited. Both are listed with free text input and output, subject to project-specific rate limits. You can change the comma-separated free-model fallback list with `GEMINI_MODELS`. Free-tier prompts may be used to improve Google products. Google Search grounding is unavailable on the free tier, so resource suggestions come from Gemini's knowledge and are not verified as live search results. See [Gemini 4 Hydrogen pricing and limits](https://ai.google.dev/gemini-api/docs/models/gemini-4-hydrogen), [Gemini 3.5 Flash-Lite pricing](https://ai.google.dev/gemini-api/docs/models/gemini-3.5-flash-lite), and [rate limits](https://ai.google.dev/gemini-api/docs/rate-limits) before using it with sensitive notes.

The Docker API image includes Tesseract and Poppler. For local API runs in Ubuntu or WSL, install them once with `sudo apt update && sudo apt install -y poppler-utils tesseract-ocr tesseract-ocr-eng`. No environment variables are needed when these tools are on `PATH`. Check with `pdfinfo -v`, `pdftotext -v`, `pdftoppm -v`, `tesseract --version`, and `tesseract --list-langs` (English should be listed). Restart the API after installing. The `/health` response reports `missingDocumentTools` if any executable is unavailable.

## Run the CI checks locally

From `apps/web`, run the frontend checks:

```sh
npm ci
npm audit --audit-level=high
npm run lint
npm run test:unit
npm run build
npx playwright install chromium
npm run test:e2e
```

From the repository root, run the backend checks:

```sh
dotnet restore apps/api-tests/AIOrganiser.Api.Tests.csproj -warnaserror:NU1903,NU1904
dotnet format apps/api-tests/AIOrganiser.Api.Tests.csproj --verify-no-changes --no-restore
dotnet test apps/api-tests/AIOrganiser.Api.Tests.csproj --configuration Release --no-restore
```

The Docker smoke check needs Docker Desktop with this WSL distro integrated:

```sh
docker compose config --quiet
docker compose up --build --detach --wait --wait-timeout 120
curl --fail --silent --show-error http://localhost:8080/health
curl --fail --silent --show-error http://localhost:3000/ | grep -q 'Log in. Choose your space.'
docker compose down --remove-orphans
```

## CI and branch workflow

Open feature and fix pull requests into `develop`. When a release is ready, open a pull request from `develop` into `main`. CI runs on pull requests into either branch and on pushes to both branches. It checks frontend lint, unit tests, end-to-end tests, and build; backend formatting and tests; Semgrep code scanning with results published to GitHub; Gitleaks secret scanning; and a Docker Compose build and smoke test.

Require the named CI checks in GitHub branch protection settings for `develop` and `main`; repository files cannot enable those settings.

## Product direction

The repo now includes the Focus Flow account flow, named workspaces for both modes, per-workspace notes, tasks, deadline reminders, and the ASP.NET Core workspace API. Further School and Work organizer tools and shared features that combine both modes remain to be built.
