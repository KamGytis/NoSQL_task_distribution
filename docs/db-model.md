# Database model

MongoDB (database `tracker`) holds every record. Redis, ClickHouse and Elasticsearch hold
derived data that can be rebuilt from it. See [architecture.md](architecture.md) for how they fit
together.

## MongoDB

```mermaid
erDiagram
    users ||--o{ projects : "member of (embedded)"
    projects ||--o{ issues : contains
    projects ||--o{ sprints : plans
    sprints |o--o{ issues : "sprintId (null = backlog)"
    issues ||--o{ comments : has
    issues ||--o{ worklogs : has
    issues ||--o{ issue_history : "changes"
    users ||--o{ notifications : receives
    projects ||--o{ invitations : sends
    users ||--o{ saved_filters : owns

    users {
        ObjectId _id
        string email UK
        string passwordHash
        string firstName
        string lastName
        date dateOfBirth
        date createdAt
    }
    projects {
        ObjectId _id
        string key UK "e.g. SHOP, never changes"
        string name
        string description
        string leadId
        array members "[{userId, role}]"
        date createdAt
    }
    issues {
        ObjectId _id
        string key UK "e.g. SHOP-15"
        string projectId
        string sprintId
        string assigneeId
        string reporterId
        string title
        string description
        string status "TODO, IN_PROGRESS, DONE"
        long version "optimistic locking"
        date createdAt
    }
    sprints {
        ObjectId _id
        string projectId
        string name
        string status "PLANNED, ACTIVE, COMPLETED"
        date createdAt
        date startedAt
        date completedAt
        long version
    }
    comments {
        ObjectId _id
        string issueId
        string issueKey
        string projectId
        string authorId
        string text
        array mentions "user ids"
        date createdAt
        date editedAt
    }
    worklogs {
        ObjectId _id
        string issueId
        string issueKey
        string projectId
        string userId
        int minutes "1 to 1440"
        date startedAt
        string note
        date createdAt
        date updatedAt
    }
    issue_history {
        ObjectId _id
        string issueId
        string issueKey
        string projectId
        string actorId
        string action "CREATED, UPDATED, TRANSITIONED, DELETED"
        array changes "[{field, oldValue, newValue}]"
        date createdAt
        bool analyticsExported
        bool searchIndexed
    }
    notifications {
        ObjectId _id
        string userId "recipient"
        string type "MENTION, ASSIGNED"
        string actorId
        string projectId
        string issueKey
        string commentId
        bool read
        date createdAt "TTL 90 days"
    }
    invitations {
        ObjectId _id
        string projectId
        string projectName
        string invitedUserId
        string invitedBy
        string role
        string status "PENDING, ACCEPTED, DECLINED"
        date createdAt
    }
    saved_filters {
        ObjectId _id
        string ownerId
        string projectId
        string name
        string status
        string assigneeId
        string titleContains
        date createdAt
        date updatedAt
    }
```

### Collections

| Collection | Contents |
|---|---|
| `users` | Accounts. Passwords are BCrypt hashes |
| `projects` | Projects with their member list and roles embedded |
| `issues` | Issues with a unique key, status, assignee, reporter and optional sprint |
| `sprints` | Planned, active and completed sprints of a project |
| `comments` | Issue comments with the ids of mentioned members |
| `worklogs` | Time logged on issues |
| `issue_history` | Append-only audit trail; also the outbox for analytics and search |
| `notifications` | Mention and assignment notifications |
| `invitations` | Project invitations and their answers |
| `saved_filters` | Personal saved issue filters |

### Embedded or referenced

| Data | Choice | Why |
|---|---|---|
| Project members | Embedded in `projects` | Small, always read with the project, and every permission check needs them. One read answers "is this user a member, with which role?" |
| Issues | Own collection, `projectId` reference | Unbounded, queried on their own (board, backlog, search, detail) |
| Comments, worklogs, history | Own collections, `issueId` reference | Grow without limit; an issue document would hit the 16 MB limit and every issue save would rewrite them |
| Notifications | Own collection | Per recipient, expire on their own |
| Sprint of an issue | `sprintId` on the issue | Moving an issue is one field update; a sprint's issues are one indexed query |

Some fields are copied on purpose: `issueKey` on comments, worklogs and history (keys never
change, and history must survive issue deletion), `projectId` on comments and worklogs (a
permission check from a comment id needs no second read), and `projectName` on invitations.

### Indexes

| Collection | Index | Serves |
|---|---|---|
| `users` | `email` unique | Login, duplicate check, mentions |
| `projects` | `key` unique | Key uniqueness |
| `projects` | `members.userId` | "My projects" |
| `issues` | `key` unique | `/issues/{key}` and key uniqueness |
| `issues` | `projectId` | Board and backlog |
| `issues` | `assigneeId` | Assignee filters and data export |
| `sprints` | `{projectId: 1, createdAt: -1}` | Sprint list |
| `sprints` | `projectId` unique where `status = ACTIVE` | At most one active sprint per project, enforced by the database |
| `comments` | `{issueId: 1, createdAt: 1}` | Comments of an issue in order |
| `comments` | `projectId` | Project deletion |
| `worklogs` | `{issueId: 1, startedAt: -1}` | Worklogs of an issue |
| `worklogs` | `projectId` | Project deletion |
| `issue_history` | `{issueId: 1, createdAt: -1}` | History tab |
| `issue_history` | `{projectId: 1, createdAt: -1}` | Project activity feed |
| `issue_history` | `{analyticsExported: 1, createdAt: 1, _id: 1}` | Analytics export batches |
| `issue_history` | `{searchIndexed: 1, createdAt: 1, _id: 1}` | Search indexing batches |
| `notifications` | `{userId: 1, read: 1, createdAt: -1}` | Inbox and unread count |
| `notifications` | `createdAt` TTL 90 days | Old notifications delete themselves |
| `invitations` | `projectId`, `invitedUserId` | Pending invitations per project and per user |
| `saved_filters` | `{ownerId: 1, createdAt: -1}` | My filters |

Indexes are created at startup from the model annotations (`auto-index-creation: true`).

### Consistency

- **Concurrent edits:** `issues` and `sprints` carry a `version`. A save based on an old version
  fails, and the API answers **409** "Issue changed. Reload it and try again."
- **Issue numbers:** taken from a Redis counter with `INCR`, which is atomic, and protected by the
  unique `key` index.
- **One active sprint:** the partial unique index, plus a short Redis lock around sprint changes.
- **Deleting a project or issue** removes its dependent documents. History entries stay, so the
  audit trail and analytics keep deleted issues.

## Redis

| Key or channel | Type | TTL | Purpose |
|---|---|---|---|
| `tracker:session:sessions:{id}` | hash | 30 min idle | Login session |
| `tracker:issue-counter:{PROJECT KEY}` | string | none | Last issue number of the project |
| `tracker:cache:project:{id}:revision` | string | none | Bumped on every change in the project |
| `tracker:cache:project:{id}:{view}:{revision}` | string (JSON) | 60 s | Board, backlog and report results |
| `tracker:sprint-lock:{projectId}` | string | 30 s | Lock around sprint start, complete and issue moves |
| `tracker:board-events` | pub/sub channel | | Live board events to all backend instances |

Report cache keys look like
`tracker:cache:project:{projectId}:report-events:v1:{from}:{to}:{revision}`. Because the revision is
part of the key, a change makes old entries unreachable at once; they expire on their own.

## ClickHouse

Table `tracker.analytics_events`, created by `docker/clickhouse/001_analytics_events.sql`:

| Column | Type | Purpose |
|---|---|---|
| `event_id` | String | MongoDB `issue_history` id |
| `project_id` | String | Project id |
| `issue_id` | String | Issue id |
| `issue_key` | String | Issue key |
| `actor_id` | String | User who made the change |
| `event_type` | LowCardinality(String) | `ISSUE_CREATED`, `ISSUE_UPDATED`, `ISSUE_TRANSITIONED`, `ISSUE_DELETED` |
| `changes_json` | String | JSON array of field changes |
| `occurred_at_ms` | Int64 | Event time, Unix milliseconds |
| `occurred_at` | DateTime64(3, UTC) | Materialized from `occurred_at_ms` |

- Engine `ReplacingMergeTree`, partitioned by month, ordered by `(project_id, event_id)`.
- The exporter sends history entries in batches of 100 and then marks them `analyticsExported`.
  A retried batch inserts the same `event_id` again; queries use `FINAL`, so it is counted once.
- Reports filter by project and time range, and group by `event_type` (totals) or by UTC day and
  `event_type` (daily activity). Ranges are at most 366 days.

`docker/clickhouse/002_test_database.sql` creates `tracker_analytics_test` with the same table for
the backend end-to-end tests.

## Elasticsearch

The tracker-issues-v1 index is defined in
backend/src/main/resources/elasticsearch/issues-index.json.
The backend creates the index with this mapping when it does not exist yet,
before it indexes the first document.

| Field | Mapping |
|---|---|
| projectId | keyword |
| deleted | boolean |
| key | text with a lowercase keyword subfield named exact |
| title | search_as_you_type |
| description | text |

- The document id is the MongoDB issue id.
- Entries of `issue_history` that are not `searchIndexed` are processed in batches of 100. Each
  loads the current issue and indexes it, then the entry is marked.
- Document versions are the MongoDB issue version plus one, with external version checks, so a
  stale update never replaces a newer document.
- Deleted issues become a `deleted: true` marker with the largest possible version; searches
  exclude them.
- To rebuild a lost index, clear the `searchIndexed` markers in MongoDB; the indexer replays the
  history.

## User data archive

`GET /api/v1/users/me/export` reads the existing collections; there is no export collection.

| File | Selection |
|---|---|
| `profile.json` | The user, as returned by `/users/me` |
| `projects.json` | Projects where `members.userId` is the user; only the user's own membership |
| `issues.json` | Issues the user reported or is assigned to, in projects they can still access |
| `comments.json` | `authorId` is the user |
| `worklogs.json` | `userId` is the user |
| `saved-filters.json` | `ownerId` is the user |
| `notifications.json` | `userId` is the user |
| `invitations.json` | `invitedUserId` or `invitedBy` is the user |
| `issue-history.json` | `actorId` is the user |
| `manifest.json` | Format version, export time and record counts |

Every collection is read with an explicit list of included fields, so password hashes, session
data and the internal `analyticsExported` / `searchIndexed` markers never leave the server.
