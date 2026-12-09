# High-Level Design (HLD)

## SplitEase: Group Expense Splitter API

Related documents: [PRD.md](PRD.md) · [LLD.md](LLD.md)

---

## 1. Purpose

This document describes the overall architecture of SplitEase: the main components, how they talk to each other, how data flows through the system, and the key design decisions with their trade-offs. Implementation details (tables, columns, functions, request/response formats) are in the LLD.

## 2. System Context

```mermaid
flowchart LR
    Client["API client<br/>(Postman / future frontend)"] -- "HTTP + JSON<br/>X-User-Id header" --> API
    subgraph Docker Compose
        API["Express API<br/>container: api"] -- "SQL over pg pool" --> DB[("PostgreSQL 16<br/>container: db<br/>volume: pgdata")]
        Cron["node-cron<br/>reminderJob<br/>(inside api process)"] -- SQL --> DB
    end
```

- **Client:** anything that can send HTTP requests. In v1 this is Postman / Thunder Client. A frontend can be added later without changing the API.
- **API container:** the Node.js + Express application. It also hosts the cron scheduler.
- **DB container:** PostgreSQL with a named Docker volume so data survives container restarts.

## 3. Architecture Style

A **layered monolith**, one Express app split into clear layers:

```
Request
  → Middleware (logger, identifyUser, requireMember, validateBody)
  → Route (URL + HTTP method → controller)
  → Controller (reads req, calls service, picks status code, sends JSON)
  → Service (business rules + SQL queries)
  → db/pool (single shared pg connection pool)
  → PostgreSQL
Errors from any layer → next(err) → errorHandler → JSON error response
```

**Why this style:** the app is small, so a monolith is simpler to run, debug and explain than microservices. Layers keep responsibilities separate: controllers never contain SQL, services never touch `req`/`res`.

## 4. Main Components

| Component | Responsibility |
|---|---|
| `server.js` | Loads config, creates the Express app, starts the cron job, listens on `PORT` |
| `app.js` | Registers global middleware, routes, `notFound` and `errorHandler` |
| Routes | Map URLs and HTTP methods to controllers and attach per-route middleware |
| Controllers | Translate HTTP into service calls and service results into HTTP responses |
| Services | Business logic: split calculation, balance calculation, membership rules, all SQL |
| Middleware | Cross-cutting checks: logging, user identification, membership, validation, errors |
| `db/pool.js` | One shared `pg.Pool`, plus a `withTransaction()` helper |
| `jobs/reminderJob.js` | Nightly job that finds debtors and writes reminder rows |
| `db/migrations/*.sql` | Creates tables, keys, constraints and indexes |
| `config/env.js` | Reads and checks environment variables at startup |

## 5. Data Model (Conceptual)

```mermaid
erDiagram
    USERS ||--o{ GROUP_MEMBERS : "is in"
    GROUPS ||--o{ GROUP_MEMBERS : "has"
    USERS ||--o{ GROUPS : "creates"
    GROUPS ||--o{ EXPENSES : "contains"
    USERS ||--o{ EXPENSES : "pays"
    EXPENSES ||--|{ EXPENSE_SPLITS : "is split into"
    USERS ||--o{ EXPENSE_SPLITS : "owes share of"
    GROUPS ||--o{ SETTLEMENTS : "contains"
    USERS ||--o{ SETTLEMENTS : "pays / receives"
    USERS ||--o{ REMINDERS : "receives"
    GROUPS ||--o{ REMINDERS : "for"
```

- `group_members` is a **join table** that solves the many-to-many relationship between users and groups.
- `expense_splits` is another join table: one expense is shared by many users, and one user shares many expenses.
- Money is always stored as **integer paise** (`amount_paise`), never as floats.

## 6. Key Data Flows

### 6.1 Add an expense

```mermaid
sequenceDiagram
    participant C as Client
    participant M as Middleware
    participant Ctl as expenseController
    participant S as expenseService
    participant DB as PostgreSQL
    C->>M: POST /api/groups/7/expenses {description, amountPaise, splitBetween}
    M->>M: identifyUser → requireMember → validateBody
    M->>Ctl: req.user, req.body valid
    Ctl->>S: createExpense(groupId, paidBy, data)
    S->>S: calculateEqualSplits(amount, userIds)
    S->>DB: BEGIN
    S->>DB: INSERT INTO expenses ... RETURNING id
    S->>DB: INSERT INTO expense_splits (one row per member)
    S->>DB: COMMIT (or ROLLBACK on any error)
    S-->>Ctl: expense with splits
    Ctl-->>C: 201 Created + JSON
```

### 6.2 View balances

1. Client calls `GET /api/groups/:groupId/balances`.
2. Middleware confirms the user is a member.
3. `balanceService` runs **one SQL query** that JOINs `group_members` with `users`, then LEFT JOINs totals from `expenses` (what each person paid), `expense_splits` (what each person owes) and `settlements` (money sent and received), grouped per user.
4. Net balance = paid − owed + settlements sent − settlements received. Positive = gets money back, negative = owes money.
5. Results are ordered from biggest debtor to biggest creditor.

### 6.3 Nightly reminder job

1. `node-cron` triggers `reminderJob` at the time in `REMINDER_CRON` (default 9 PM).
2. The job reuses the balance query for every group.
3. For each member whose balance is below −`REMINDER_MIN_PAISE`, it inserts a reminder row with `ON CONFLICT DO NOTHING`, so a rerun on the same day never creates duplicates.
4. The job logs how many reminders it created. Any error is logged and does not crash the server.

## 7. Key Design Decisions

| Decision | Choice | Alternatives considered | Why |
|---|---|---|---|
| Database | PostgreSQL | MongoDB | Data is relational (users ↔ groups ↔ expenses). Foreign keys protect integrity, and JOINs + `GROUP BY` compute balances in one query. |
| Query layer | Raw SQL with `pg` | Prisma / Sequelize ORM | Raw SQL keeps JOINs and transactions visible, which matters for explaining them. Parameterized queries (`$1`, `$2`) prevent SQL injection. |
| Money type | Integer paise | `FLOAT` / `NUMERIC` rupees | Floats cause rounding errors (0.1 + 0.2 ≠ 0.3). Integers are exact and simple. |
| Split rounding | Extra paise go to the first members | Round everyone, lose paise | Splits must always add up exactly to the expense. |
| Balance storage | Calculated on request | Stored balance column | No risk of a stored total going out of sync. Groups are small, so it's fast enough. |
| User identification | `X-User-Id` header | JWT login | Keeps the project small. Auth is not one of this project's goals. Easy to swap later because only `identifyUser` changes. |
| Scheduler | `node-cron` inside the API process | OS cron, separate worker container | One less container to run. Fine at this scale. |
| Deployment | Docker Compose (api + db) | Install Postgres locally | Same setup on every machine with one command. |

## 8. Error Handling Strategy

- Services throw an `AppError(statusCode, message)` for expected problems (not found, forbidden, conflict).
- PostgreSQL errors are mapped to HTTP errors in one place: unique violation (`23505`) → 409, foreign key violation (`23503`) → 400 or 404, check violation (`23514`) → 400.
- Controllers use an `asyncHandler` wrapper so any rejected promise reaches `errorHandler`.
- `errorHandler` always returns `{ "error": { "message", "details?" } }`. Stack traces are only shown when `NODE_ENV=development`.

## 9. Non-Functional Requirements

| Area | Target | How |
|---|---|---|
| Data integrity | No orphan or half-saved data | FKs, check constraints, transactions |
| Security | No SQL injection, no secrets in Git | Parameterized queries, `.env` git-ignored |
| Performance | Balance query under 50 ms for a 50-member group | Indexes on all FK columns used in JOINs |
| Reliability | Cron job failure never crashes the API | try/catch inside the job, logged |
| Portability | Runs on any machine with Docker | `docker compose up --build` |
| Observability | Every request is logged | `requestLogger` middleware |

## 10. Deployment View

```
docker-compose.yml
├── db   (image: postgres:16-alpine)
│     ├── env: POSTGRES_USER, POSTGRES_PASSWORD, POSTGRES_DB  (from .env)
│     ├── volume: pgdata:/var/lib/postgresql/data
│     ├── init scripts: ./db/migrations → /docker-entrypoint-initdb.d
│     └── healthcheck: pg_isready
└── api  (build: ./Dockerfile, node:20-alpine)
      ├── env_file: .env   (DATABASE_URL points to host "db")
      ├── ports: 3000:3000
      └── depends_on: db (condition: service_healthy)
```

## 11. Future Improvements

- JWT authentication replacing the `X-User-Id` header.
- Unequal / percentage splits.
- Send reminders by email using a notification service.
- "Simplify debts" algorithm to minimize the number of payments needed.
- A React frontend.
