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
# Run these from the repository root.
set -a
source .env
set +a
export Supabase__Url="$NEXT_PUBLIC_SUPABASE_URL"
export Supabase__PublishableKey="$NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"
dotnet run --project apps/api/AIOrganiser.Api.csproj
```

The API starts at <http://localhost:8080>, matching the web app’s API URL. It allows local browser requests from `http://localhost:3000`. Set `AllowedOrigins` to a comma-separated list of frontend origins when deploying.

## Supabase setup

1. Create a Supabase project and run [`supabase/schema.sql`](supabase/schema.sql) in its SQL Editor. Re-running the script adds the workspace table and provisions default workspaces for existing users. New users get “My School” and “My Work” workspaces. Supabase Auth owns passwords and identities.
2. For local Next.js development, copy `apps/web/.env.example` to `apps/web/.env.local`. For Docker Compose, copy the root `.env.example` to `.env`. Fill in the project URL and publishable key from the Supabase Connect dialog. Do not put a secret/service-role key in the web app.
3. In Supabase Authentication URL Configuration, set the local Site URL to `http://localhost:3000` and add `http://localhost:3000/auth/callback` to the redirect URL allowlist.
4. Keep email confirmation enabled if you want users to verify their address before they enter the app.

The login and signup forms use Supabase Auth for identity. Supabase is the hosted identity provider and PostgreSQL database; **ASP.NET Core remains the application backend/API**. The web client sends its Supabase access token to the C# API, which forwards user-scoped database requests to Supabase PostgREST; PostgREST validates the token and the database RLS policies restrict each request to the signed-in user. In each mode, users can create and name multiple workspaces, open saved workspaces, and delete them while at least one workspace remains in that mode. Workspace notes are stored in that workspace’s `progress` JSON, so they remain separate across School and Work and across multiple workspaces. The ASP.NET Core API owns these workspace endpoints; Next.js does not implement backend server actions.

## CI and branch workflow

Open feature and fix pull requests into `develop`. When a release is ready, open a pull request from `develop` into `main`. CI runs on pull requests into either branch and on pushes to both branches. It checks frontend lint, unit tests, end-to-end tests, and build; backend formatting and tests; Semgrep code scanning with results published to GitHub; Gitleaks secret scanning; and a Docker Compose build and smoke test.

Require the named CI checks in GitHub branch protection settings for `develop` and `main`; repository files cannot enable those settings.

## Product direction

The repo now includes the Focus Flow account flow, named workspaces for both modes, per-workspace progress notes, and the ASP.NET Core workspace API. The School and Work organizer tools and shared features that combine both modes remain to be built.
