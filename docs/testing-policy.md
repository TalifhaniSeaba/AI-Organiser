# Testing Policy

## 1. Purpose

This policy defines how Focus Flow changes are checked before merge. It describes the repository's current CI gates and the level of regression coverage expected for future changes.

## 2. Principles

- Test observable behavior and important boundaries, not implementation details that can change freely.
- Prefer small deterministic unit tests for pure logic and components, API integration tests for HTTP behavior, and browser tests for end-to-end user journeys.
- Do not rely on a live Gemini, SMTP, or personal Supabase account in routine CI. Stub external services or use isolated test projects when their integration behavior must be exercised.
- Keep test data synthetic. Never commit real credentials, bearer tokens, personal notes, recordings, or user data.
- Run the narrowest useful check while iterating, then run the relevant complete CI checks before proposing a merge.

## 3. Test levels

### Static and build checks

- ESLint (`npm run lint`) for frontend quality and framework rules.
- TypeScript/Next.js production build (`npm run build`) for type and bundling validation.
- `dotnet format ... --verify-no-changes` for backend formatting.
- Dependency audit, Semgrep, and Gitleaks checks for known dependency risks, code patterns, and exposed secrets.

### Unit tests

- Frontend: Vitest with Testing Library. Cover pure utilities, form validation, important interactive state, error and pending states, and accessibility-facing names/roles.
- Backend: xUnit. Cover validation, API behavior, provider error mapping, and data transformations where practical.
- Keep network, clock, and browser APIs deterministic through injected fakes or mocks.

### Integration tests

- Use `WebApplicationFactory` or equivalent in-process hosting for API routes.
- Stub Supabase, Gemini, and SMTP boundaries. Assert status codes, response shape, auth enforcement, validation, and provider-failure mapping.
- Validate RLS and database migrations using an isolated Supabase/PostgreSQL test project when those policies change; do not use a production database.

### End-to-end tests

- Playwright tests exercise high-value browser journeys in Chromium against the running web app.
- Cover navigation and core user actions with isolated test accounts/data where authentication or persistence is involved.
- Avoid assertions based solely on fragile layout details. Prefer roles, labels, and user-visible outcomes.
- Retain traces/reports on failure in CI for diagnosis.

## 4. Current repository coverage

The current frontend unit suite covers workspace mode helpers and delete-note/delete-workspace dialogs. The browser suite checks the public landing page. The backend xUnit suite checks the health endpoint. These tests do not yet provide broad automated coverage for authenticated workspace flows, settings, AI generation, file extraction, reminders, or RLS behavior; changes in those areas need careful manual or added automated checks.

## 5. Required change coverage

For a change, contributors should:

1. Add or update a unit test when logic has meaningful branches, validation, or state transitions.
2. Add an API integration test when changing endpoint authentication, request/response validation, provider mapping, or data access behavior.
3. Add/update a Playwright test when changing a critical multi-step user journey or page navigation.
4. Verify SQL migrations against a disposable database when changing schema, indexes, triggers, grants, or RLS policies.
5. Document any external-service check that could not be run locally and the reason it was unavailable.

Tests should include success, invalid input, unauthorized/foreign ownership where relevant, pending/error states for asynchronous UI, and boundary values for limits.

## 6. CI gates

The GitHub Actions workflow currently runs:

| Job | Checks |
| --- | --- |
| Frontend | `npm ci`, `npm audit --audit-level=high`, ESLint, Vitest, production build, Playwright Chromium E2E. |
| Backend | .NET restore with high-severity NuGet audit warnings, format verification, xUnit tests. |
| Code scanning | Semgrep `p/default`, failing on findings. |
| Secret scanning | Gitleaks across repository history. |
| Docker smoke | Compose config validation, image build/start, API `/health`, and landing-page response. |

CI runs on pull requests to `develop`/`main`, pushes to those branches, and manual workflow dispatch. The workflow does not configure GitHub branch protection; maintainers must enable required checks in repository settings.

## 7. Local commands

```sh
# apps/web
npm ci
npm run lint
npm run test:unit
npm run build
npx playwright install chromium
npm run test:e2e

# repository root
dotnet restore apps/api-tests/AIOrganiser.Api.Tests.csproj -warnaserror:NU1903,NU1904
dotnet format apps/api-tests/AIOrganiser.Api.Tests.csproj --verify-no-changes --no-restore
dotnet test apps/api-tests/AIOrganiser.Api.Tests.csproj --configuration Release --no-restore
```

The Docker smoke job additionally requires Docker and valid placeholder public Supabase values to build the frontend. It verifies startup and public responses; it does not verify authenticated data operations or third-party credentials.

## 8. Failure handling and reporting

- Fix regressions before merging. Do not suppress a failing test without understanding and documenting the reason.
- If a test is flaky, capture a trace/log, isolate the nondeterminism, and either fix it or quarantine it with an owner and follow-up issue.
- A provider outage or quota exhaustion is not a reason to make routine CI depend on live provider calls. Validate local error mapping through a fake response.
- Report which commands ran, their results, and any checks skipped because of environment or external-service limits.

