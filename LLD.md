# Low-Level Design (LLD)

## SplitEase: Group Expense Splitter API

Related documents: [PRD.md](PRD.md) · [HLD.md](HLD.md)

---

## 1. Folder Structure

```
splitease/
├── .env.example
├── .gitignore                 # node_modules, .env
├── Dockerfile
├── docker-compose.yml
├── package.json
├── README.md
├── PRD.md  HLD.md  LLD.md
├── postman/
│   └── SplitEase.postman_collection.json
├── db/
│   └── migrations/
│       └── 001_init.sql       # tables, keys, constraints, indexes
└── src/
    ├── server.js              # starts app + cron
    ├── app.js                 # express app, middleware, routes
    ├── config/
    │   └── env.js             # reads + checks env variables
    ├── db/
    │   └── pool.js            # pg Pool + withTransaction()
    ├── middleware/
    │   ├── requestLogger.js
    │   ├── identifyUser.js
    │   ├── requireMember.js
    │   ├── validateBody.js
    │   ├── notFound.js
    │   └── errorHandler.js
    ├── routes/
    │   ├── userRoutes.js
    │   ├── groupRoutes.js
    │   └── healthRoutes.js
    ├── controllers/
    │   ├── userController.js
    │   ├── groupController.js
    │   ├── expenseController.js
    │   └── balanceController.js
    ├── services/
    │   ├── userService.js
    │   ├── groupService.js
    │   ├── expenseService.js
    │   ├── balanceService.js
    │   ├── settlementService.js
    │   └── reminderService.js
    ├── jobs/
    │   └── reminderJob.js
    └── utils/
        ├── AppError.js
        ├── asyncHandler.js
        ├── pgErrorMap.js
        └── splitCalculator.js
```

## 2. Database Schema (`db/migrations/001_init.sql`)

```sql
CREATE TABLE users (
  id          SERIAL PRIMARY KEY,
  name        VARCHAR(80)  NOT NULL,
  email       VARCHAR(120) NOT NULL UNIQUE,
  created_at  TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE TABLE groups (
  id          SERIAL PRIMARY KEY,
  name        VARCHAR(80) NOT NULL,
  created_by  INT NOT NULL REFERENCES users(id),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- many-to-many: users <-> groups
CREATE TABLE group_members (
  group_id    INT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  user_id     INT NOT NULL REFERENCES users(id),
  joined_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (group_id, user_id)                 -- composite PK, no duplicates
);

CREATE TABLE expenses (
  id            SERIAL PRIMARY KEY,
  group_id      INT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  paid_by       INT NOT NULL REFERENCES users(id),
  description   VARCHAR(120) NOT NULL,
  amount_paise  INT NOT NULL CHECK (amount_paise > 0),
  spent_on      DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- many-to-many: expenses <-> users (who shares each expense)
CREATE TABLE expense_splits (
  expense_id   INT NOT NULL REFERENCES expenses(id) ON DELETE CASCADE,
  user_id      INT NOT NULL REFERENCES users(id),
  share_paise  INT NOT NULL CHECK (share_paise >= 0),
  PRIMARY KEY (expense_id, user_id)
);

CREATE TABLE settlements (
  id            SERIAL PRIMARY KEY,
  group_id      INT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  from_user_id  INT NOT NULL REFERENCES users(id),
  to_user_id    INT NOT NULL REFERENCES users(id),
  amount_paise  INT NOT NULL CHECK (amount_paise > 0),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (from_user_id <> to_user_id)
);

CREATE TABLE reminders (
  id             SERIAL PRIMARY KEY,
  user_id        INT NOT NULL REFERENCES users(id),
  group_id       INT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  owed_paise     INT NOT NULL,
  reminder_date  DATE NOT NULL DEFAULT CURRENT_DATE,
  UNIQUE (user_id, group_id, reminder_date)       -- cron rerun never duplicates
);

-- indexes on FK columns used in JOINs and filters
CREATE INDEX idx_expenses_group      ON expenses(group_id);
CREATE INDEX idx_expenses_paid_by    ON expenses(paid_by);
CREATE INDEX idx_splits_user         ON expense_splits(user_id);
CREATE INDEX idx_settlements_group   ON settlements(group_id);
CREATE INDEX idx_members_user        ON group_members(user_id);
```

### Key rules enforced by the database

| Rule | Enforced by |
|---|---|
| Email is unique | `UNIQUE` on `users.email` |
| A user can be in a group only once | Composite PK on `group_members` |
| An expense can't point to a missing group or user | Foreign keys |
| Deleting a group removes its expenses, splits, settlements, reminders | `ON DELETE CASCADE` |
| Amounts are positive | `CHECK` constraints |
| You can't settle with yourself | `CHECK (from_user_id <> to_user_id)` |

## 3. Environment Variables (`.env.example`)

```env
PORT=3000
NODE_ENV=development
POSTGRES_USER=splitease
POSTGRES_PASSWORD=change-me
POSTGRES_DB=splitease
DATABASE_URL=postgres://splitease:change-me@db:5432/splitease
REMINDER_CRON=0 21 * * *
REMINDER_MIN_PAISE=100
```

`src/config/env.js` reads these with `dotenv`, converts numbers, and **throws at startup** if `DATABASE_URL` is missing, so the app never starts half-configured.

## 4. Middleware Details

| File | Signature | Logic | Errors |
|---|---|---|---|
| `requestLogger.js` | `(req, res, next)` | Saves `Date.now()`, listens to `res.on('finish')`, logs `METHOD path status ms` | – |
| `identifyUser.js` | `async (req, res, next)` | Reads `req.header('X-User-Id')`, checks it's a positive integer, `SELECT id, name, email FROM users WHERE id = $1`, sets `req.user` | 401 if missing / not found |
| `requireMember.js` | `async (req, res, next)` | `SELECT 1 FROM group_members WHERE group_id = $1 AND user_id = $2` using `req.params.groupId` and `req.user.id` | 404 if group missing, 403 if not a member |
| `validateBody.js` | `validateBody(rules) → (req, res, next)` | Each rule: `{ field, type, required, min, max }`. Collects every problem, not just the first | 400 with `details: [...]` |
| `notFound.js` | `(req, res)` | `404 { error: { message: "Route not found" } }` | – |
| `errorHandler.js` | `(err, req, res, next)` | If `err` is `AppError` → its status. If `err.code` is a Postgres code → mapped through `pgErrorMap`. Else 500. Logs 500s with the stack | – |

Order in `app.js`:

```js
app.use(express.json());
app.use(requestLogger);
app.use('/api/health', healthRoutes);
app.use('/api/users', userRoutes);      // identifyUser applied inside, except POST /
app.use('/api/groups', identifyUser, groupRoutes);
app.use(notFound);
app.use(errorHandler);                  // must be last
```

## 5. API Specification

All responses are JSON. All routes except `POST /api/users` and `GET /api/health` need the `X-User-Id` header.

### 5.1 `POST /api/users`: register

Request:
```json
{ "name": "Surya", "email": "surya@example.com" }
```
Responses: `201` user object · `400` invalid body · `409` email already exists

### 5.2 `GET /api/users/me`

`200` `{ "id": 1, "name": "Surya", "email": "surya@example.com" }`

### 5.3 `GET /api/users/me/reminders`

`200` list of reminders joined with group names, newest first:
```json
[{ "groupId": 7, "groupName": "Goa Trip", "owedPaise": 42000, "reminderDate": "2026-12-09" }]
```

### 5.4 `POST /api/groups`: create group

Request `{ "name": "Goa Trip" }` → `201` group. The creator is inserted into `group_members` in the same transaction.

### 5.5 `GET /api/groups`: my groups

`200` groups the user belongs to, with member count, newest first.

### 5.6 `GET /api/groups/:groupId`: group with members

`200`
```json
{ "id": 7, "name": "Goa Trip", "createdBy": { "id": 1, "name": "Surya" },
  "members": [{ "id": 1, "name": "Surya" }, { "id": 2, "name": "Ravi" }] }
```
`403` not a member · `404` no such group

### 5.7 `POST /api/groups/:groupId/members`

Request `{ "userId": 2 }` → `201` · `400` user doesn't exist (FK error) · `409` already a member

### 5.8 `POST /api/groups/:groupId/expenses`

Request:
```json
{ "description": "Dinner", "amountPaise": 120000, "splitBetween": [1, 2, 3, 4], "spentOn": "2026-12-08" }
```
Rules: `amountPaise` integer > 0; `splitBetween` non-empty, no duplicates, every id must be a group member (otherwise `400`). `paid_by` is always `req.user.id`.

`201`
```json
{ "id": 15, "description": "Dinner", "amountPaise": 120000, "paidBy": 1,
  "splits": [{ "userId": 1, "sharePaise": 30000 }, { "userId": 2, "sharePaise": 30000 }, ...] }
```

### 5.9 `GET /api/groups/:groupId/expenses`

Query parameters (all optional):

| Param | Example | Effect |
|---|---|---|
| `paidBy` | `2` | Only expenses paid by user 2 |
| `from` / `to` | `2026-12-01` | Date range on `spent_on` |
| `sort` | `amount_desc` | One of `date_desc` (default), `date_asc`, `amount_desc`, `amount_asc` |

`sort` is mapped through a fixed whitelist object to an `ORDER BY` clause. User input is **never** concatenated into SQL.

### 5.10 `DELETE /api/groups/:groupId/expenses/:expenseId`

Allowed for the payer or the group creator. `204` · `403` not allowed · `404` not found in this group.

### 5.11 `GET /api/groups/:groupId/balances`

`200`
```json
[
  { "userId": 2, "name": "Ravi",  "paidPaise": 0,      "owedPaise": 42000, "netPaise": -42000 },
  { "userId": 1, "name": "Surya", "paidPaise": 120000, "owedPaise": 30000, "netPaise": 90000 }
]
```
Negative = owes money. Positive = should get money back. The sum of `netPaise` is always 0.

### 5.12 `POST /api/groups/:groupId/settlements`

Request `{ "toUserId": 1, "amountPaise": 30000 }` (from = `req.user`) → `201` · `400` same user / bad amount / receiver not a member

### 5.13 `GET /api/health`

`200 { "status": "ok", "db": "up" }` (runs `SELECT 1`) · `503` if the DB is unreachable. Docker uses this for the API healthcheck.

## 6. Key Functions

### 6.1 `utils/splitCalculator.js`: `calculateEqualSplits(amountPaise, userIds)`

```
base      = Math.floor(amountPaise / userIds.length)
remainder = amountPaise % userIds.length
return userIds.map((id, i) => ({ userId: id, sharePaise: base + (i < remainder ? 1 : 0) }))
```
Example: ₹100.00 (10000 paise) between 3 → 3334, 3333, 3333 (sum 10000 ✔).

### 6.2 `db/pool.js`: `withTransaction(fn)`

```
client = await pool.connect()
try   { await client.query('BEGIN'); result = await fn(client); await client.query('COMMIT'); return result }
catch (e) { await client.query('ROLLBACK'); throw e }
finally { client.release() }
```

### 6.3 `expenseService.createExpense(groupId, paidBy, body)`

1. Check every id in `splitBetween` is a member: `SELECT user_id FROM group_members WHERE group_id = $1 AND user_id = ANY($2)`. Count must match, else `AppError(400)`.
2. `splits = calculateEqualSplits(...)`.
3. `withTransaction`: insert into `expenses ... RETURNING *`, then insert each split row.
4. Return the expense with its splits.

### 6.4 `expenseService.listExpenses(groupId, filters)`: JOIN + filtering + ordering

```sql
SELECT e.id, e.description, e.amount_paise, e.spent_on,
       u.id AS paid_by_id, u.name AS paid_by_name,
       COUNT(es.user_id)::int AS shared_by
FROM expenses e
JOIN users u            ON u.id = e.paid_by
JOIN expense_splits es  ON es.expense_id = e.id
WHERE e.group_id = $1
  AND ($2::int  IS NULL OR e.paid_by  = $2)
  AND ($3::date IS NULL OR e.spent_on >= $3)
  AND ($4::date IS NULL OR e.spent_on <= $4)
GROUP BY e.id, u.id
ORDER BY <whitelisted clause>;
```

### 6.5 `balanceService.getGroupBalances(groupId)`: JOINs + GROUP BY

```sql
SELECT u.id AS user_id, u.name,
       COALESCE(p.paid, 0)     AS paid_paise,
       COALESCE(o.owed, 0)     AS owed_paise,
       COALESCE(p.paid, 0) - COALESCE(o.owed, 0)
         + COALESCE(s.sent, 0) - COALESCE(r.received, 0) AS net_paise
FROM group_members gm
JOIN users u ON u.id = gm.user_id
LEFT JOIN (SELECT paid_by AS user_id, SUM(amount_paise)::int AS paid
           FROM expenses WHERE group_id = $1 GROUP BY paid_by) p ON p.user_id = u.id
LEFT JOIN (SELECT es.user_id, SUM(es.share_paise)::int AS owed
           FROM expense_splits es JOIN expenses e ON e.id = es.expense_id
           WHERE e.group_id = $1 GROUP BY es.user_id) o ON o.user_id = u.id
LEFT JOIN (SELECT from_user_id AS user_id, SUM(amount_paise)::int AS sent
           FROM settlements WHERE group_id = $1 GROUP BY from_user_id) s ON s.user_id = u.id
LEFT JOIN (SELECT to_user_id AS user_id, SUM(amount_paise)::int AS received
           FROM settlements WHERE group_id = $1 GROUP BY to_user_id) r ON r.user_id = u.id
WHERE gm.group_id = $1
ORDER BY net_paise ASC;
```

Why `LEFT JOIN`: a member who never paid or owed anything must still appear with 0. An inner `JOIN` would drop them.
Why `::int`: Postgres returns `SUM` of `INT` as `bigint`, which `pg` gives back as a string.

### 6.6 `jobs/reminderJob.js`

```
export function startReminderJob() {
  cron.schedule(env.REMINDER_CRON, runReminderJob);
}

export async function runReminderJob() {
  try {
    groups = SELECT id FROM groups
    for each group:
      balances = await getGroupBalances(group.id)
      for each b where b.net_paise < -env.REMINDER_MIN_PAISE:
        INSERT INTO reminders (user_id, group_id, owed_paise)
        VALUES ($1, $2, $3) ON CONFLICT (user_id, group_id, reminder_date) DO NOTHING
    log `reminderJob: created N reminders`
  } catch (err) { log error, never rethrow }   // a failed job must not crash the API
}
```
`runReminderJob` is exported separately so it can be triggered manually for the demo (`npm run reminders:now`).

### 6.7 `utils/pgErrorMap.js`

| Postgres code | Meaning | HTTP |
|---|---|---|
| `23505` | unique_violation | 409 Conflict |
| `23503` | foreign_key_violation | 400 Bad Request |
| `23514` | check_violation | 400 Bad Request |
| `22P02` | invalid_text_representation (bad id) | 400 Bad Request |

## 7. Docker

### `Dockerfile`

```dockerfile
FROM node:20-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY src ./src
EXPOSE 3000
CMD ["node", "src/server.js"]
```

### `docker-compose.yml`

```yaml
services:
  db:
    image: postgres:16-alpine
    env_file: .env
    volumes:
      - pgdata:/var/lib/postgresql/data
      - ./db/migrations:/docker-entrypoint-initdb.d
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U $${POSTGRES_USER}"]
      interval: 5s
      retries: 10
  api:
    build: .
    env_file: .env
    ports:
      - "3000:3000"
    depends_on:
      db:
        condition: service_healthy
volumes:
  pgdata:
```

`COPY package*.json` comes before `COPY src` so Docker caches the `npm ci` layer, and code changes rebuild fast.

## 8. Test Checklist (manual, Postman collection in repo)

| # | Test | Expected |
|---|---|---|
| 1 | Register same email twice | 2nd call → 409 |
| 2 | Call `/api/groups` without `X-User-Id` | 401 |
| 3 | Non-member opens a group | 403 |
| 4 | Add ₹100 expense split between 3 | Splits 3334 / 3333 / 3333 |
| 5 | Add expense with `amountPaise: -5` | 400 |
| 6 | Split with a non-member id | 400, nothing saved |
| 7 | Balances after expenses | Sum of `netPaise` = 0 |
| 8 | Member with no expenses | Appears with 0 (LEFT JOIN works) |
| 9 | Settlement to self | 400 |
| 10 | Filter `?paidBy=2&sort=amount_desc` | Only user 2's expenses, biggest first |
| 11 | Delete expense as a non-payer, non-creator | 403 |
| 12 | `npm run reminders:now` twice | Same reminders, no duplicates |
| 13 | `docker compose up --build` on a fresh clone | API + DB start, `/api/health` → 200 |
| 14 | Unknown route | 404 JSON |

## 9. Viva Cheat Sheet: Concept → Exact File

| Concept | Show this | Be ready to explain |
|---|---|---|
| RESTful endpoint design | `src/routes/groupRoutes.js` | Nouns not verbs, nested resources (`/groups/:id/expenses`), correct methods |
| HTTP status codes | `expenseController.js`, `pgErrorMap.js` | 201 vs 200, 204 on delete, 401 vs 403, 409 on duplicates |
| Middleware | `src/middleware/`, order in `app.js` | Why `errorHandler` is last, what `next(err)` does |
| Relational schema with PK/FK | `db/migrations/001_init.sql` | Composite PKs on join tables, `ON DELETE CASCADE`, why money is integer paise |
| SQL JOINs | `balanceService.js` | INNER vs LEFT JOIN, why LEFT keeps members with no expenses |
| Filtering, ordering, grouping | `expenseService.listExpenses` | Optional filters with `$2 IS NULL OR`, whitelisted `ORDER BY`, `GROUP BY` |
| Env variables & secrets | `.env.example`, `config/env.js`, `.gitignore` | Why `.env` is never committed, fail-fast on missing config |
| Git workflow | GitHub branches + PRs | Branch naming, Conventional Commits, PR per feature |
| Docker | `Dockerfile`, `docker-compose.yml` | Layer caching, healthcheck + `depends_on`, named volume, `db` hostname |
| Scheduled jobs / cron | `src/jobs/reminderJob.js` | Cron syntax `0 21 * * *`, idempotency with `ON CONFLICT DO NOTHING` |
| *(backup)* Transactions | `db/pool.js`, `expenseService.createExpense` | What happens if the 2nd insert fails, ROLLBACK |
