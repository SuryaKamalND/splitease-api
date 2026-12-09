# Product Requirements Document (PRD)

## SplitEase: Group Expense Splitter API

Prepared for Project Score viva · Viva 1 of 3 · Concepts claimed: **10** · Points: **2.5** (1.5 mandatory + 1.0 optional)

---

## 1. Problem Statement

Hostel roommates, trip groups and project teams share costs all the time: groceries, cabs, Wi-Fi, a team dinner. Today this is tracked in a WhatsApp chat or a notes app, so people forget who paid, totals get calculated wrong, and someone always ends up chasing friends for money.

SplitEase is a backend service that lets a group record shared expenses, splits each expense equally between the members who took part, and always knows the net balance of every member ("Ravi owes ₹420, Priya gets back ₹310"). Members can record settlements when they pay each other back. Every night a scheduled job checks all groups and creates reminders for members who still owe money. The whole system runs with one command using Docker.

The data is naturally relational (users belong to groups, expenses belong to groups and are paid by users, each expense is split among users), so it is stored in PostgreSQL with proper primary and foreign keys, and balances are calculated with SQL JOINs and grouping.

## 2. Project Goals

### Business Goals

- Remove manual calculation of "who owes whom".
- Reduce awkward follow-ups by sending automatic daily reminders.
- Keep a permanent, trustworthy record of every shared expense and settlement.

### Technical Goals

- Design a clean RESTful API with correct HTTP status codes.
- Model the data relationally in PostgreSQL with primary keys, foreign keys and constraints.
- Calculate balances in the database using JOINs, `GROUP BY` and ordering, not in loops in JavaScript.
- Use Express middleware for cross-cutting concerns (logging, user identification, validation, errors).
- Keep all secrets in environment variables.
- Run the API and database with Docker Compose.
- Run a scheduled cron job for daily reminders.
- Follow a clean Git workflow (feature branches, pull requests, meaningful commits).

## 3. Stakeholders & Users

### Group Member

- Joins groups
- Adds expenses they paid for
- Views the expense history of a group
- Views their own and others' balances
- Records a settlement after paying someone back
- Sees reminders when they owe money

### Group Creator

- Everything a member can do
- Creates the group
- Adds members to the group
- Deletes wrong expenses

### Future Scope

- **Mobile/web frontend team:** builds a UI on top of this API.
- **Notification service:** sends reminders by email or WhatsApp instead of storing them.

## 4. User Stories

### Group Member

- As a member, I want to register with my name and email so my expenses are tied to me.
- As a member, I want to add an expense I paid ("Dinner, ₹1,200, split between 4 people") so everyone's share is calculated automatically.
- As a member, I want to see all expenses of my group, newest first, so I can verify them.
- As a member, I want to filter expenses by who paid them so I can check my own spending.
- As a member, I want to see the net balance of every member so I know exactly who owes whom.
- As a member, I want to record "I paid Ravi ₹300" so my balance updates.
- As a member, I want to see reminders for money I still owe so I don't forget.

### Group Creator

- As a creator, I want to create a group and add members so we can start tracking.
- As a creator, I want to delete an expense that was added by mistake so balances stay correct.
- As a creator, I want only group members to be able to add expenses to the group so outsiders can't change our data.

## 5. Scope & Workflow

### In Scope

- User registration (no passwords; user is identified by an `X-User-Id` header for simplicity)
- Group creation and membership
- Adding, listing, filtering and deleting expenses
- Equal split of each expense among selected members (with correct paise rounding)
- Balance calculation per group
- Settlements between members
- Nightly reminder job (cron)
- Health check endpoint
- Dockerized API + PostgreSQL

### Out of Scope (v1)

- Login with passwords / JWT (not needed for this project's goal)
- Unequal or percentage splits
- Multiple currencies
- Sending real emails or WhatsApp messages (reminders are stored and readable through the API)
- Frontend UI

### Workflow

1. User registers (`POST /api/users`)
2. User creates a group (`POST /api/groups`) and becomes its first member
3. Creator adds members (`POST /api/groups/:id/members`)
4. A member adds an expense and chooses who shares it (`POST /api/groups/:id/expenses`)
5. The expense and its splits are saved together in one database transaction
6. Anyone in the group views balances (`GET /api/groups/:id/balances`)
7. A member who paid someone back records a settlement (`POST /api/groups/:id/settlements`)
8. Every night at 9 PM the cron job calculates balances and creates reminders for members who owe more than ₹1
9. Members read their reminders (`GET /api/users/me/reminders`)

## 6. Technical Overview

### Proposed Technology Stack

| Layer | Choice |
|---|---|
| Runtime | Node.js 20 |
| Framework | Express.js |
| Database | PostgreSQL 16 |
| DB driver | `pg` (raw SQL, so JOINs are visible and explainable) |
| Scheduler | `node-cron` |
| Validation | Hand-written validation middleware |
| Containers | Docker + Docker Compose |
| API testing | Postman / Thunder Client collection in repo |
| Version control | Git & GitHub |

### Core Modules

- Users Module
- Groups & Membership Module
- Expenses Module
- Balances Module
- Settlements Module
- Reminder Job Module

### Major Functionalities

- Relational schema with primary keys, foreign keys, unique and check constraints
- Expense creation inside a transaction (expense + splits saved together, or not at all)
- Balance calculation with JOINs and `GROUP BY`
- Filtering and ordering of expense lists
- Middleware chain: request logger, user identification, membership check, body validation, centralized error handler
- Nightly cron job for reminders
- One-command startup with Docker Compose

### High-Level System Architecture

```
API client (Postman / future frontend)
      |  HTTP + JSON
      v
Express API (Docker container: api)
  ├── requestLogger → identifyUser → requireMember → validateBody
  ├── routes → controllers → services
  ├── errorHandler (last middleware)
  └── node-cron: reminderJob (runs nightly)
      |  SQL (pg pool)
      v
PostgreSQL (Docker container: db)
  users, groups, group_members, expenses, expense_splits, settlements, reminders
```

## 7. Features & REST API Endpoints

Each feature lists the Project Score concept(s) it demonstrates and the endpoint(s) that implement it.

| Feature | Concept(s) Demonstrated | REST Endpoint(s) |
|---|---|---|
| Register user | RESTful design, HTTP status codes (201, 409), Request validation | `POST /api/users` |
| Get my profile | Middleware (`identifyUser`) | `GET /api/users/me` |
| Create group | Relational schema (FK `created_by`), RESTful design | `POST /api/groups` |
| Get group with members | SQL JOINs (`groups` ⋈ `group_members` ⋈ `users`) | `GET /api/groups/:groupId` |
| List my groups | SQL JOINs, Ordering | `GET /api/groups` |
| Add member | PK/FK (composite primary key), HTTP 409 on duplicate | `POST /api/groups/:groupId/members` |
| Add expense | Transaction, FK constraints, HTTP 201/400/403 | `POST /api/groups/:groupId/expenses` |
| List expenses (filter + sort) | SQL JOINs, Filtering & ordering | `GET /api/groups/:groupId/expenses?paidBy=&from=&to=&sort=` |
| Delete expense | RESTful design, HTTP 204/403/404, `ON DELETE CASCADE` | `DELETE /api/groups/:groupId/expenses/:expenseId` |
| View balances | SQL JOINs + `GROUP BY` + aggregate functions | `GET /api/groups/:groupId/balances` |
| Record settlement | FK constraints, Check constraints, HTTP 201/400 | `POST /api/groups/:groupId/settlements` |
| View my reminders | SQL JOINs, Cron output | `GET /api/users/me/reminders` |
| Nightly reminders | Scheduled jobs / cron | *(no endpoint, runs in background)* |
| Health check | Docker healthcheck, system design | `GET /api/health` |

## 8. HTTP Status Code Usage

| Status | When It's Used |
|---|---|
| 200 OK | Successful GET |
| 201 Created | User, group, member, expense or settlement created |
| 204 No Content | Expense deleted |
| 400 Bad Request | Missing or invalid fields (negative amount, empty split list, bad date) |
| 401 Unauthorized | `X-User-Id` header missing or user does not exist |
| 403 Forbidden | User is not a member of the group, or tries to delete an expense they don't own and they aren't the creator |
| 404 Not Found | Group, expense or user not found |
| 409 Conflict | Email already registered, member already in group |
| 500 Internal Server Error | Unexpected error, caught by the centralized error handler |

## 9. All API Endpoints

### Users

- `POST /api/users`
- `GET /api/users/me`
- `GET /api/users/me/reminders`

### Groups

- `POST /api/groups`
- `GET /api/groups`
- `GET /api/groups/:groupId`
- `POST /api/groups/:groupId/members`

### Expenses

- `POST /api/groups/:groupId/expenses`
- `GET /api/groups/:groupId/expenses`
- `DELETE /api/groups/:groupId/expenses/:expenseId`

### Balances & Settlements

- `GET /api/groups/:groupId/balances`
- `POST /api/groups/:groupId/settlements`

### System

- `GET /api/health`

## 10. Middleware & Cross-Cutting Concerns

- **requestLogger:** logs method, path, status code and response time for every request.
- **identifyUser:** reads the `X-User-Id` header, loads the user from the database and attaches `req.user`; returns 401 if missing or unknown.
- **requireMember:** checks that `req.user` belongs to `:groupId`; returns 403 otherwise.
- **validateBody(rules):** checks required fields and types before the controller runs; returns 400 with a list of problems.
- **errorHandler:** final Express error middleware; turns known errors into the right status code and JSON shape, and hides internal details for 500s.
- **notFound:** returns 404 JSON for unknown routes.

## 11. Environment Variables & Secrets

| Variable | Purpose |
|---|---|
| `PORT` | Express server port |
| `DATABASE_URL` | PostgreSQL connection string |
| `POSTGRES_USER` / `POSTGRES_PASSWORD` / `POSTGRES_DB` | Used by the Postgres container in Docker Compose |
| `REMINDER_CRON` | Cron expression for the reminder job (default `0 21 * * *`, 9 PM daily) |
| `REMINDER_MIN_PAISE` | Minimum debt before a reminder is created (default `100` = ₹1) |
| `NODE_ENV` | `development` / `production` (controls error detail in responses) |

All secrets live in a git-ignored `.env` file. The repo contains only `.env.example` with placeholder values. Docker Compose reads the same `.env` file.

## 12. Risks & Assumptions

### Risks

- Rounding errors when splitting amounts that don't divide evenly (₹100 / 3). **Mitigation:** store money as integer paise and give the extra paise to the first members in the split, so the splits always add up exactly to the expense.
- A crash between saving an expense and saving its splits could leave broken data. **Mitigation:** both inserts run in one transaction.
- The cron job could create duplicate reminders if it runs twice. **Mitigation:** unique constraint on (`user_id`, `group_id`, `reminder_date`).

### Assumptions

- Users identify themselves honestly with `X-User-Id` (acceptable for v1; JWT is future scope).
- All amounts are in Indian Rupees.
- Groups are small (under 50 members), so balances are computed on request without caching.

## 13. Success Metrics

- Splits of every expense add up exactly to the expense amount (0 paise difference).
- The sum of all balances in a group is always exactly 0.
- `docker compose up` starts a working API and database on a fresh machine with no other setup.
- The reminder job runs without errors every night and never creates duplicates.

## 14. Project Score Concept Mapping & Points

Concepts already cleared on my Project Score dashboard (not claimed again): React component composition, useEffect, Async data fetching, Client-side routing, Problem modeling, System design basics, Server-side error handling.

### Mandatory concepts claimed (7)

| Concept | Pts | Category | Where it lives |
|---|---|---|---|
| RESTful endpoint design | 0.2 | Backend & System Design | `src/routes/*.js` |
| HTTP status codes used correctly | 0.2 | Backend & System Design | `src/controllers/*.js`, `src/utils/AppError.js` |
| Middleware | 0.2 | Backend & System Design | `src/middleware/*.js` |
| Relational schema design with PK/FK | 0.2 | SQL (Postgres) | `db/migrations/001_init.sql` |
| SQL JOINs | 0.2 | SQL (Postgres) | `src/services/balanceService.js`, `groupService.js` |
| Environment variables & secrets management | 0.2 | Engineering Practices | `.env.example`, `src/config/env.js` |
| Git workflow | 0.3 | Engineering Practices | Branches, PRs and commit history on GitHub |

**Mandatory covered: 1.5 pts**

### Optional concepts claimed (3)

| Concept | Pts | Category | Where it lives |
|---|---|---|---|
| Containerization with Docker | 0.5 | Engineering Practices | `Dockerfile`, `docker-compose.yml` |
| Scheduled jobs / cron | 0.3 | System & Integration | `src/jobs/reminderJob.js` |
| Filtering, ordering, grouping | 0.2 | SQL (Postgres) | `expenseService.listExpenses`, `balanceService` |

**Optional added: 1.0 pts**

### Backup concept (built in, claim only on a retry)

| Concept | Pts | Where it lives |
|---|---|---|
| Transactions | 0.2 | `expenseService.createExpense` (`BEGIN` / `COMMIT` / `ROLLBACK`) |

**Total for this viva: 1.5 (mandatory) + 1.0 (optional) = 2.5 pts**

### Overall plan across all three projects

| Project | Viva | Points |
|---|---|---|
| Already cleared | – | 1.4 |
| 01) SplitEase | Viva 1 | 2.5 |
| 02) LinkStash | Viva 2 | 1.6 |
| 03) QuizForge | Viva 3 | 2.2 |
| **Total** | | **7.7** (need 6.0) |

All 25 mandatory concepts are covered (7 already cleared + 18 across these three vivas), which the rules require before optional points count. Optional points planned: 1.0 + 0.5 + 1.6 = 3.1 (at least 1.4 needed).
