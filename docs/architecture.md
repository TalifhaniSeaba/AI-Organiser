# Architecture Diagram

This page gives a visual overview of the current runtime. For component responsibilities and decisions, see the [SAS](SAS.md). For requirements, see the [SRS](SRS.md).

![Focus Flow system architecture diagram](assets/architecture.svg)

## Context and container view

```mermaid
flowchart LR
  User([Signed-in user]) --> Browser[Browser]
  Browser --> Web[Next.js web app<br/>React + TypeScript]
  Browser -->|Auth session / profile / password| Auth[Supabase Auth]
  Web -->|Bearer token + JSON / uploads| API[ASP.NET Core API<br/>.NET 10]
  API -->|Publishable key + forwarded user token| PostgREST[Supabase PostgREST]
  PostgREST --> DB[(Supabase PostgreSQL<br/>RLS protected)]
  API -->|Prompts, audio, optional grounded search| Gemini[Google Gemini API]
  API -->|PDF text / OCR processes| Tools[Poppler + Tesseract]
  Reminder[Reminder background worker] -->|Service-role query + sent marker| PostgREST
  Reminder -->|SMTP email| SMTP[SMTP server]
  Web -->|Calendar template URL| GCal[Google Calendar web]
```

## Main data flow

```mermaid
sequenceDiagram
  actor U as User
  participant W as Web app
  participant A as ASP.NET API
  participant S as Supabase Auth/PostgREST
  participant G as Gemini
  U->>W: Select workspace and action
  W->>S: Read current auth session
  S-->>W: Access token
  W->>A: API request + bearer token
  A->>S: User-scoped PostgREST request
  S->>S: Validate token and apply RLS
  S-->>A: Owned workspace records
  opt AI action
    A->>G: Selected note text and prompt
    G-->>A: Generated response and optional source metadata
  end
  A-->>W: JSON result / error
  W-->>U: Render result or actionable error
```

## Data ownership diagram

```mermaid
erDiagram
  AUTH_USER ||--|| PROFILE : owns
  AUTH_USER ||--o{ MODE_PROGRESS : tracks
  AUTH_USER ||--o{ WORKSPACE : owns
  WORKSPACE ||--o{ NOTE : contains
  WORKSPACE ||--o{ TASK : contains
  WORKSPACE ||--o{ SCHEDULE_ITEM : contains
  WORKSPACE ||--o{ MEETING : contains
  AUTH_USER ||--o{ NOTE : owns
  AUTH_USER ||--o{ TASK : owns
  AUTH_USER ||--o{ SCHEDULE_ITEM : owns
  AUTH_USER ||--o{ MEETING : owns
```

All workspace-scoped records carry a workspace and user owner. RLS and foreign-key/cascade rules protect ownership and deletion behavior. Activity generation currently returns transient JSON to the client and is intentionally absent from the persisted entity diagram.

## Trust boundaries

1. **Browser to Supabase Auth:** public publishable key plus user session. Profile and password updates are Auth operations.
2. **Browser to API:** user token is sent over HTTP(S); API validates and forwards it for PostgREST RLS context.
3. **API to Gemini/SMTP:** server-side credentials stay in API configuration. Selected note content/audio may leave the app for AI processing.
4. **Reminder worker to database:** service-role key is restricted to server-side reminder operations and must not be exposed in the web app.

