# Architecture

The tracker is a Jira-style issue tracker: projects with members and roles, issues on a Kanban
board, sprints, comments with mentions, time logging, search, reports and a personal data export.
It is one Spring Boot backend and one React frontend, backed by four databases. Each database
does the job it is best at.

## Overview

```mermaid
flowchart LR
    browser["Browser<br/>React + Vite"]

    subgraph backend["Spring Boot backend :8080"]
        api["REST API<br/>/api/v1"]
        ws["WebSocket<br/>/api/v1/projects/{id}/board/live"]
        services["Services<br/>permissions and business rules"]
        jobs["Background jobs<br/>analytics export, search indexing"]
    end

    mongo[("MongoDB<br/>main data")]
    redis[("Redis<br/>sessions, counters,<br/>cache, locks, pub/sub")]
    clickhouse[("ClickHouse<br/>analytics events")]
    elastic[("Elasticsearch<br/>issue search")]

    browser -- "HTTP + SESSION cookie" --> api
    browser <-- "live board events" --> ws
    api --> services
    services --> mongo
    services --> redis
    services -- "reports" --> clickhouse
    services -- "search" --> elastic
    jobs -- "reads pending issue_history" --> mongo
    jobs -- "inserts events" --> clickhouse
    jobs -- "indexes issues" --> elastic
    redis -- "board events" --> ws
```

| Part | Technology | Responsibility |
|---|---|---|
| Frontend | React 19, TypeScript, Vite, React Router, axios | Pages for projects, board, backlog, issues, search, reports and settings |
| Backend | Java 21, Spring Boot 4, Spring Security, Spring Session | REST API, permissions, business rules, WebSocket, background jobs |
| MongoDB | Document database | Source of truth for every record |
| Redis | Key-value store | Login sessions, issue numbers, read cache, sprint locks, event fan-out |
| ClickHouse | Column store | Append-only analytics events and report aggregations |
| Elasticsearch | Search engine | Full-text search and key/title suggestions |

## Backend layers

```
controller/  HTTP only: parse the request, call one service, return a DTO
service/     permissions, business rules, database access through repositories
repository/  Spring Data MongoDB repositories
model/       MongoDB documents and enums
dto/         request and response records
realtime/    WebSocket handler, handshake check and Redis event publisher
seed/        demo data, only when seed.enabled=true
security/    current user lookup and login against MongoDB
config/      security, WebSocket, ClickHouse and search clients
```

Requests flow `controller → service → repository → database`. Controllers never touch a database.

### Permissions

Every project has members with one of three roles: `VIEWER` < `MEMBER` < `ADMIN`.
`PermissionService.requireRole(projectId, userId, minimum)` runs at the start of each service
method. A user who is not a member gets **404** (the project's existence is not revealed); a member
with too low a role gets **403**. Authors may edit their own comments and worklogs; admins may delete
anyone's. A project always keeps at least one admin.

### Sessions

Logging in stores the Spring Security context in a Redis-backed HTTP session
(`tracker:session:*`, 30 minutes). The browser holds only an `HttpOnly`, `SameSite=Lax`
`SESSION` cookie. Every endpoint except register and login requires it.

## How a change flows through the system

Moving an issue on the board shows how the databases cooperate.

```mermaid
sequenceDiagram
    autonumber
    actor Egle as Eglė (browser)
    participant API as Backend
    participant Mongo as MongoDB
    participant Redis as Redis
    participant CH as ClickHouse
    participant ES as Elasticsearch
    actor Ruta as Rūta (browser)

    Egle->>API: POST /issues/SHOP-5/transition {status: DONE}
    API->>Mongo: check membership, load issue
    API->>Mongo: save issue (optimistic @Version check)
    API->>Mongo: insert issue_history entry
    API->>Redis: bump project cache revision
    API->>Redis: PUBLISH tracker:board-events
    API-->>Egle: 200 updated issue
    Redis-->>API: event (every backend instance)
    API-->>Ruta: WebSocket message
    Ruta->>API: GET /projects/{id}/board (reload)
    Note over API,ES: within a few seconds, background jobs
    API->>Mongo: read history not yet exported / indexed
    API->>CH: INSERT analytics event
    API->>ES: index issue (external version)
    API->>Mongo: mark entry exported / indexed
```

1. **MongoDB is written first and is the source of truth.** Issues carry a `@Version`, so two
   people saving the same issue at once get **409** instead of overwriting each other.
2. **Every change writes one `issue_history` entry** (created, updated, transitioned, deleted,
   assigned). The history is append-only and powers the issue's history tab.
3. **The same entry feeds the other databases.** Two scheduled jobs read entries that are not yet
   marked `analyticsExported` / `searchIndexed`, write them to ClickHouse and Elasticsearch, then
   set the marker. If ClickHouse or Elasticsearch is down, the entries simply stay pending and are
   retried; the user's request never fails because of them. This is an outbox pattern without a
   separate outbox collection.
4. **Board events go out through Redis pub/sub.** Each backend instance subscribes and forwards the
   event to its own WebSocket clients, so live updates work with any number of instances. Events
   carry only the project, issue key, change type and actor; clients reload what they show, through
   the normal permission-checked REST endpoints.

## Redis

| Key or channel | Purpose |
|---|---|
| `tracker:session:*` | Login sessions (Spring Session), 30 minute timeout |
| `tracker:issue-counter:{PROJECT KEY}` | `INCR` gives the next issue number, so keys like `SHOP-15` never repeat, even under concurrent creates |
| `tracker:cache:project:{id}:revision` | Incremented on every change in the project |
| `tracker:cache:project:{id}:{view}:{revision}` | Cached board, backlog and reports, 60 second TTL. A new revision makes old entries unreachable, so there is no explicit invalidation |
| `tracker:sprint-lock:{projectId}` | Short lock (30 s) around sprint start, complete and issue moves, so two admins cannot start two sprints at once |
| `tracker:board-events` (channel) | Live board events, fanned out to all backend instances |

## ClickHouse

One table, `tracker.analytics_events`, created by `docker/clickhouse/001_analytics_events.sql` on
the container's first start. It is a `ReplacingMergeTree` ordered by `(project_id, event_id)`;
the event ID is the MongoDB history ID, so a retried export never double-counts. Reports query it
with `FINAL` and group by event type, or by day and event type.

## Elasticsearch

Index `tracker-issues-v1`, created by the backend with the mapping in
`backend/src/main/resources/elasticsearch/issues-index.json`. Titles use `search_as_you_type` for
suggestions; `key.exact` is a lowercase keyword for exact key matches and sorting. Documents use
external versions (the MongoDB issue version plus one), so a late, stale update can never
overwrite a newer one. Deleted issues become `deleted: true` markers that searches exclude.

## Frontend

```
frontend/src/
├── api/         one module per backend area, thin axios wrappers
├── auth/        session check on load, login, logout, route guard
├── pages/       one component per route
├── components/  shared pieces: project tabs, forms, chart, badges
├── realtime/    useBoardUpdates: WebSocket with reconnect and batching
└── test/        fixtures and fakes for Vitest
```

| Route | Page |
|---|---|
| `/login`, `/register` | Authentication |
| `/` | My projects and pending invitations |
| `/projects/:id/board` | Kanban board, live |
| `/projects/:id/backlog` | Sprints and backlog, live |
| `/issues/:key` | Issue details, comments and history |
| `/projects/:id/search` | Search with suggestions |
| `/projects/:id/reports` | Event totals and daily activity chart |
| `/projects/:id/settings` | Project details, members, invitations |
| `/settings` | Profile and data archive download |

In development, Vite serves the frontend on port 5173 and proxies `/api` (including WebSocket
upgrades) to the backend on 8080, so the browser sees one origin and the session cookie just works.

## Testing

| Suite | Command | Needs |
|---|---|---|
| Backend unit tests | `./mvnw test "-Dtest=!*E2ETest"` | Nothing |
| Backend end-to-end | `./mvnw test "-Dtest=*E2ETest"` | Docker databases |
| Frontend unit tests | `npm test` | Nothing |
| Frontend end-to-end | `npm run e2e` | Backend and databases running |

The backend end-to-end tests use separate `tracker_test` and `tracker_analytics_test` databases,
so development data is not touched.
