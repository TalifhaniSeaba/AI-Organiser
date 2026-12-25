# AI Organiser

AI Organiser is a web application planned around two workspaces, School and Work, plus general features that can use information from both. Each workspace will keep its own saved progress for a user.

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
docker compose up --build
```

The web app is at <http://localhost:3000> and the API health endpoint is at <http://localhost:8080/health>.

## Run locally

Requirements: Node.js 22+, npm, and the .NET 10 SDK.

```sh
cd apps/web
npm ci
npm run dev
```

In a second terminal:

```sh
dotnet run --project apps/api/AIOrganiser.Api.csproj
```

The API allows local browser requests from `http://localhost:3000`. Set `AllowedOrigins` to a comma-separated list of frontend origins when deploying.

## CI and branch workflow

Open feature and fix pull requests into `develop`. When a release is ready, open a pull request from `develop` into `main`. CI runs on pull requests into either branch and on pushes to both branches. It checks frontend lint, unit tests, end-to-end tests, and build; backend formatting, tests, and build; dependency security; CodeQL; and a Docker Compose build and smoke test.

See [CONTRIBUTING.md](CONTRIBUTING.md) for the local workflow. Require the named CI checks in GitHub branch protection settings for `develop` and `main`; repository files cannot enable those settings.

## Product direction

This commit establishes the application structure and local development workflow. Authentication, workspace selection, per-mode progress storage, and shared general features will be added on top of this foundation.
