# REST API

- **Base path:** `/api/v1`
- **Authentication:** register, then log in. The server sets an `HttpOnly` `SESSION` cookie
  (stored in Redis, 30 minute idle timeout). Every endpoint except register and login requires it.
- **Format:** JSON in and out, timestamps in ISO-8601 UTC.
- **Interactive docs:** with the backend running, Swagger UI is at
  `http://localhost:8080/swagger-ui.html` and the OpenAPI document at `/v3/api-docs`.

## Roles

Each project member has one role. A higher role can do everything a lower one can.

| Role | Can |
|---|---|
| `VIEWER` | Read the project: board, backlog, issues, comments, history, search, reports |
| `MEMBER` | Also create, edit, move and assign issues, plan issues into sprints, comment, log time |
| `ADMIN` | Also edit and delete the project, manage members and invitations, manage sprints, delete issues |

The **Role** column below is the minimum role in the issue's or project's project. "Any" means
any logged-in user.

## Errors

Errors use HTTP status codes and a JSON body with a human-readable `message`:

```json
{
  "timestamp": "2026-12-10T11:22:38.470Z",
  "status": 409,
  "error": "Conflict",
  "message": "Email already registered",
  "path": "/api/v1/auth/register"
}
```

Validation errors (400) also list each failing field in `errors[]` with `field` and
`defaultMessage`.

| Status | Meaning |
|---|---|
| 400 | Invalid input, or a rule was broken (e.g. moving an issue from To do straight to Done) |
| 401 | Not logged in, or the session expired |
| 403 | A project member whose role is too low |
| 404 | Not found, **or not a member of the project** (a project's existence is not revealed to outsiders) |
| 409 | Conflict: duplicate email or key, someone else changed the issue first, last admin leaving |
| 503 | ClickHouse (reports), Elasticsearch (search) or the export is temporarily unavailable |

## Auth and users

| Method | Endpoint | Role | Description |
|---|---|---|---|
| POST | `/auth/register` | none | Create an account. Body: `firstName`, `lastName`, `dateOfBirth` (ISO date such as `2000-05-14`, from 1900-01-01 to today), `email`, `password` (8 to 72 characters). 201 with the user |
| POST | `/auth/login` | none | Body: `email`, `password`. Sets the `SESSION` cookie. 200 with the user, 401 on wrong credentials |
| POST | `/auth/logout` | Any | Ends the session. 204 |
| GET | `/users/me` | Any | The logged-in user |
| GET | `/users/me/export` | Any | Download all your data as `user-data.zip`. See [the archive contents](db-model.md#user-data-archive) |

## Projects and members

| Method | Endpoint | Role | Description |
|---|---|---|---|
| POST | `/projects` | Any | Create a project; you become its admin. Body: `key` (2 to 10 capitals or digits, starting with a letter, cannot change later), `name`, `description` |
| GET | `/projects` | Any | Projects you are a member of, each with `members` and `myRole` |
| GET | `/projects/{id}` | VIEWER | One project |
| PUT | `/projects/{id}` | ADMIN | Change `name` and `description` |
| DELETE | `/projects/{id}` | ADMIN | Delete the project with its issues, sprints, comments, worklogs and invitations. 204 |
| PUT | `/projects/{id}/members/{userId}` | ADMIN | Change a member's role. Body: `role`. 409 if it would leave no admin |
| DELETE | `/projects/{id}/members/{userId}` | ADMIN, or VIEWER for yourself | Remove a member, or leave the project. 409 for the last admin |

## Invitations

| Method | Endpoint | Role | Description |
|---|---|---|---|
| POST | `/projects/{id}/invitations` | ADMIN | Invite an existing user. Body: `email`, `role` |
| GET | `/invitations` | Any | Your pending invitations |
| POST | `/invitations/{id}/accept` | Invited user | Join the project with the invited role |
| POST | `/invitations/{id}/decline` | Invited user | Decline |

## Issues

Issue keys (`SHOP-15`) are accepted in any letter case.

| Method | Endpoint | Role | Description |
|---|---|---|---|
| POST | `/projects/{id}/issues` | MEMBER | Create an issue in To do. Body: `title` (≤ 150), `description` (≤ 2000). 201 |
| GET | `/projects/{id}/issues` | VIEWER | All issues of the project, newest first |
| GET | `/issues/{key}` | VIEWER | One issue |
| PUT | `/issues/{key}` | MEMBER | Change `title` and `description` |
| POST | `/issues/{key}/transition` | MEMBER | Change status. Body: `status`. Allowed: To do → In progress → Done, In progress → To do, Done → In progress |
| DELETE | `/issues/{key}` | ADMIN | Delete the issue with its comments and worklogs. 204 |
| PUT | `/issues/{key}/assignee` | MEMBER | Body: `assigneeId`, a member who can edit issues. Notifies the assignee |
| DELETE | `/issues/{key}/assignee` | MEMBER | Unassign |
| GET | `/issues/{key}/history` | VIEWER | Every change to the issue, newest first: action, actor, changed fields |

Updates to an issue that someone else changed in the meantime return **409** "Issue changed.
Reload it and try again."

## Board

| Method | Endpoint | Role | Description |
|---|---|---|---|
| GET | `/projects/{id}/board` | VIEWER | Columns To do, In progress and Done with their issues, counts, the statuses each column can move to (`movesTo`) and your `myRole` |
| WebSocket | `/projects/{id}/board/live` | VIEWER | Live updates, see below |

### Live board updates

Open a WebSocket to `ws://<host>/api/v1/projects/{id}/board/live`. The browser sends the session
cookie with the upgrade request. The handshake is refused with 401 when not logged in, 404 for
someone who is not a member and 403 for a page on another origin (allowed origins are set with
`REALTIME_ALLOWED_ORIGINS`, default `http://localhost:5173`).

The server sends one message per change to any issue in the project, by anyone:

```json
{ "projectId": "6b1a…", "issueKey": "SHOP-5", "type": "TRANSITIONED", "actorId": "6b1a…" }
```

`type` is `CREATED`, `UPDATED`, `TRANSITIONED`, `DELETED` or `SPRINT_CHANGED`. Messages carry no
issue data; reload the board or backlog through the REST API. Anything the client sends is
ignored.

## Sprints and backlog

| Method | Endpoint | Role | Description |
|---|---|---|---|
| POST | `/projects/{id}/sprints` | ADMIN | Create a planned sprint. Body: `name` (≤ 100). 201 |
| GET | `/projects/{id}/sprints` | VIEWER | All sprints of the project |
| GET | `/projects/{id}/backlog` | VIEWER | Issues that are in no sprint |
| GET | `/sprints/{sprintId}/issues` | VIEWER | Issues in a sprint |
| PUT | `/issues/{key}/sprint` | MEMBER | Move an issue into a planned or active sprint. Body: `sprintId`. 409 for a completed sprint |
| DELETE | `/issues/{key}/sprint` | MEMBER | Move an issue back to the backlog |
| POST | `/sprints/{sprintId}/start` | ADMIN | Start a planned sprint. 409 if another sprint is active |
| POST | `/sprints/{sprintId}/complete` | ADMIN | Complete the active sprint. Unfinished issues stay in it |

## Comments

Mention someone by writing `@` followed by their email, for example `@egle@demo.lt`. Mentioned
project members get a notification, once per comment, even when it is edited later.

| Method | Endpoint | Role | Description |
|---|---|---|---|
| POST | `/issues/{key}/comments` | MEMBER | Body: `text` (≤ 2000). 201 |
| GET | `/issues/{key}/comments` | VIEWER | Comments, oldest first, each with `canEdit` and `canDelete` for you |
| PUT | `/comments/{id}` | Author (MEMBER) | Edit your comment |
| DELETE | `/comments/{id}` | Author, or ADMIN | Delete. 204 |

## Worklogs

| Method | Endpoint | Role | Description |
|---|---|---|---|
| POST | `/issues/{key}/worklogs` | MEMBER | Log time. Body: `minutes` (1 to 1440), `startedAt` (optional, default now), `note` (≤ 1000). 201 |
| GET | `/issues/{key}/worklogs` | VIEWER | `totalMinutes`, `totalTime` (e.g. `2h 30m`) and the `entries` |
| PUT | `/worklogs/{id}` | Author (MEMBER) | Edit your entry |
| DELETE | `/worklogs/{id}` | Author, or ADMIN | Delete. 204 |

## Notifications

| Method | Endpoint | Role | Description |
|---|---|---|---|
| GET | `/notifications?unread=false&page=0&size=20` | Any | Your mention and assignment notifications, newest first, with `unreadCount` |
| GET | `/notifications/unread-count` | Any | `{ "count": 3 }` |
| PUT | `/notifications/{id}/read` | Recipient | Mark one as read |
| PUT | `/notifications/read-all` | Any | Mark all as read |

Notifications are deleted automatically after 90 days.

## Activity

| Method | Endpoint | Role | Description |
|---|---|---|---|
| GET | `/projects/{id}/activity?page=0&size=20` | VIEWER | Every change in the project, newest first, including deleted issues. `size` at most 100 |

## Search

Served by Elasticsearch. New and changed issues become searchable within a few seconds.

| Method | Endpoint | Role | Description |
|---|---|---|---|
| GET | `/projects/{id}/search?q=&page=0&size=20` | VIEWER | Full-text search over key, title and description. `q` is 2 to 200 characters; at most the first 10,000 hits |
| GET | `/projects/{id}/suggest?q=&size=10` | VIEWER | Up to 20 `{key, title}` suggestions while typing, matching title prefixes or an exact key |

## Saved filters

Personal filters over a project's current issues.

| Method | Endpoint | Role | Description |
|---|---|---|---|
| POST | `/saved-filters` | VIEWER of `projectId` | Body: `name`, `projectId`, optional `status`, `assigneeId`, `titleContains`. 201 |
| GET | `/saved-filters` | Any | Your filters |
| GET | `/saved-filters/{id}` | Owner | One filter |
| PUT | `/saved-filters/{id}` | Owner | Replace its settings |
| DELETE | `/saved-filters/{id}` | Owner | Delete. 204 |
| GET | `/saved-filters/{id}/issues` | Owner, VIEWER | Run the filter |

## Reports

Served by ClickHouse from the analytics events. Dates are `YYYY-MM-DD`, both included, at most
366 days apart. Results are cached for up to 60 seconds and refreshed by any change.

| Method | Endpoint | Role | Description |
|---|---|---|---|
| GET | `/projects/{id}/reports/events?from=&to=` | VIEWER | Event counts by type: `[{ "eventType": "ISSUE_CREATED", "count": 14 }]` |
| GET | `/projects/{id}/reports/activity?from=&to=` | VIEWER | Counts per UTC day and type: `[{ "day": "2026-12-01", "eventType": "ISSUE_UPDATED", "count": 3 }]` |

Event types are `ISSUE_CREATED`, `ISSUE_UPDATED`, `ISSUE_TRANSITIONED` and `ISSUE_DELETED`.

## User data export

`GET /users/me/export` returns `200` with `Content-Type: application/zip`,
`Content-Disposition: attachment; filename="user-data.zip"` and `Cache-Control: no-store`.

- The archive belongs to the logged-in user and contains UTF-8 JSON files, listed in
  [db-model.md](db-model.md#user-data-archive). Empty collections are `[]`.
- Records use MongoDB Relaxed Extended JSON, so ids and dates may appear as `$oid` and `$date`.
- Passwords, password hashes, sessions and internal indexing flags are never included.
- Collections are read one after another, not as one snapshot. The archive is built in memory
  before the response starts.
- 401 when not logged in, 503 when the archive cannot be built.
