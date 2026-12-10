# Issue Tracker

A Jira-style issue tracker: projects with members and roles, issues with a status workflow, a Kanban board that updates live, a backlog with sprints, comments with `@mentions`, time logging, full-text search, reports and a personal data download.

| Part | Technology |
|---|---|
| Frontend | React 19, TypeScript, Vite (`frontend/`) |
| Backend | Java 21, Spring Boot 4, Spring Security, Maven (`backend/`) |
| Main database | MongoDB |
| Sessions, cache, issue counters, locks, live updates | Redis |
| Analytics and reports | ClickHouse |
| Full-text search | Elasticsearch |
| Local databases | Docker Compose (`docker/`) |

How the parts fit together: [`docs/architecture.md`](docs/architecture.md). Database model: [`docs/db-model.md`](docs/db-model.md). API: [`docs/api.md`](docs/api.md).

## Requirements

- Java 21 or newer. The Maven wrapper is included, so Maven does not need to be installed.
- Node.js 22 or newer, with npm.
- Docker Desktop (or Docker Engine with the Compose plugin), running. Give it at least 4 GB of memory: Elasticsearch needs about 1 GB.

## Run it

Open three terminals in the repository folder.

**1. Databases**

```bash
cd docker
docker compose up -d
```

`docker ps` should then list `mongo`, `redis`, `clickhouse` and `elasticsearch`. Elasticsearch takes up to a minute to become ready. The backend creates the search index itself, and ClickHouse creates the analytics table the first time its volume is created.

**2. Backend**, with demo data:

macOS or Linux:

```bash
cd backend
SEED_DEMO_DATA=true ./mvnw spring-boot:run
```

Windows PowerShell:

```
cd backend
$env:SEED_DEMO_DATA="true"; .\mvnw spring-boot:run
```

The API is at `http://localhost:8080/api/v1`, and Swagger UI at `http://localhost:8080/swagger-ui.html`. Leave out `SEED_DEMO_DATA` to start with an empty database.

**3. Frontend**

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`. Vite passes `/api` requests and the live board WebSocket on to the backend, so the browser only talks to port 5173.

### Demo data

With `SEED_DEMO_DATA=true` the backend fills an empty database once: five people, three projects (`SHOP` Web shop, `MOB` Mobile app, `OPS` Infrastructure) with 28 issues, sprints, comments, logged time, notifications and pending invitations. On later starts it sees the data and skips. It never touches a database that already has the demo accounts or project keys.

Every demo account has the password `demo1234`:

| Email | SHOP | MOB | OPS |
|---|---|---|---|
| `ruta@demo.lt` | Admin | Member | Viewer |
| `mantas@demo.lt` | Member | Member | Admin |
| `egle@demo.lt` | Member | | invited as Member |
| `tomas@demo.lt` | | Admin | Member |
| `ieva@demo.lt` | Viewer | invited as Viewer | |

`ruta@demo.lt` is the best account to start with.

To see live board updates, open the same board in two browsers (or a normal and a private window), log in as two different people, and move a card in one of them.

### Stopping and starting over

```bash
docker compose down
```

stops the databases and keeps the data. To delete all data as well, for example to reseed from scratch:

```bash
docker compose down -v
```

## Configuration

Everything is in `backend/src/main/resources/application.yml`. The defaults match `docker/docker-compose.yml`, so nothing needs changing for local use. These can be set as environment variables:

| Variable | Default | What it does |
|---|---|---|
| `SEED_DEMO_DATA` | `false` | Load the demo data into an empty database |
| `REALTIME_ALLOWED_ORIGINS` | `http://localhost:5173` | Browser origins allowed to open the live board WebSocket, comma separated |

Other settings, with the environment variable that overrides them where there is one:

| Setting | Default |
|---|---|
| `spring.mongodb.uri` | `mongodb://localhost:27017/tracker` |
| `spring.data.redis.host`, `port` | `localhost`, `6379` |
| `clickhouse.url`, `username`, `password` (`CLICKHOUSE_URL`, `CLICKHOUSE_USERNAME`, `CLICKHOUSE_PASSWORD`) | `jdbc:clickhouse://localhost:8123/tracker`, `tracker`, `tracker` |
| `search.url`, `index` (`SEARCH_URL`, `SEARCH_INDEX`) | `http://localhost:9200`, `tracker-issues-v1` |

Login sessions are stored in Redis under `tracker:session:*`, time out after 30 minutes and use an `HttpOnly` cookie named `SESSION`. All credentials in this repository are for local development only.

## Ports

| Service | Port |
|---|---|
| Frontend (Vite) | 5173 |
| Backend | 8080 |
| MongoDB | 27017 |
| Redis | 6379 |
| ClickHouse | 8123 (HTTP), 9000 |
| Elasticsearch | 9200 |

## Tests

Backend, from `backend/`:

```bash
./mvnw test -Dtest='*Test,!*E2ETest'
```

runs the unit tests, which need nothing else running.

```bash
./mvnw test -Dtest='*E2ETest'
```

runs the end-to-end API tests. They start the real application against the Docker databases, using a separate `tracker_test` database, so your own data is not touched. `./mvnw test` runs both. On Windows use `.\mvnw` and put the `-D` argument in double quotes.

Frontend, from `frontend/`:

```bash
npm test
```

runs the component and hook tests (Vitest).

```bash
npm run lint
```

```bash
npm run build
```

checks lint, then types and the production build.

```bash
npm run e2e
```

runs the browser tests (Playwright). They need the databases and the backend running, and start Vite themselves if it is not running. Run `npx playwright install chromium` once beforehand.

## Project layout

```
backend/src/main/java/lt/vu/tracker/
├── controller/   REST endpoints (HTTP only, no database access)
├── service/      business logic and permission checks
├── repository/   Spring Data MongoDB repositories
├── model/        MongoDB documents and enums
├── dto/          request and response objects
├── realtime/     live board updates (WebSocket and Redis pub/sub)
├── seed/         demo data
├── security/     login, sessions, current user
└── config/       security and infrastructure configuration

frontend/src/
├── pages/        one component per route
├── components/   shared UI
├── api/          typed API client
├── auth/         login state
├── projects/, issues/, reports/   feature components
├── realtime/     live board hook
├── test/         test helpers
└── e2e/          Playwright tests

docker/           docker-compose.yml and the ClickHouse init script
docs/             architecture, database model and API reference
```

## Troubleshooting

- **`Connection refused` on 27017, 6379, 8123 or 9200:** Docker is not running, or `docker compose up -d` has not been run in `docker/`.
- **Every request returns 401:** you are not logged in, your session expired after 30 minutes, or Redis is down.
- **Search returns 503:** Elasticsearch is not ready yet. Wait a minute; issues are indexed within a few seconds once it is up.
- **Reports are empty or return an error:** the ClickHouse table is missing because the volume was created before the init script was mounted. Run `docker compose down -v` and `docker compose up -d`. This deletes all data.
- **The board shows "Offline":** the WebSocket could not connect. Check that the backend is running, and if you open the frontend from another address than `http://localhost:5173`, add it to `REALTIME_ALLOWED_ORIGINS`.
- **No demo data:** `SEED_DEMO_DATA` was not set when the backend started, or the database already held data. Run `docker compose down -v` and start again.
- **`./mvnw: Permission denied`:** run `chmod +x mvnw`, or `sh mvnw ...`.
- **`mvnw` is not recognized in PowerShell:** use `.\mvnw`.
