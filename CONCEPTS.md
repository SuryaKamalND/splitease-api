# Concepts: SplitEase (Viva 1 of 3)

Concepts to claim in the Project Assessor viva for this repo: 10 (the maximum per viva).
Points and the required/optional split are from the official Project Score concept list.

## Required (mandatory)

| Concept | Category | Points | Where it lives |
|---|---|---|---|
| RESTful endpoint design | Backend & System Design | 0.2 | `src/routes/*.js` |
| HTTP status codes used correctly | Backend & System Design | 0.2 | `src/controllers/*.js`, `src/utils/AppError.js`, `src/utils/pgErrorMap.js` |
| Middleware | Backend & System Design | 0.2 | `src/middleware/*.js` |
| Relational schema design with PK/FK | SQL (Postgres) | 0.2 | `db/migrations/001_init.sql` |
| SQL JOINs | SQL (Postgres) | 0.2 | `src/services/balanceService.js`, `src/services/groupService.js` |
| Environment variables & secrets management | Engineering Practices | 0.2 | `.env.example`, `src/config/env.js` |
| Git workflow | Engineering Practices | 0.3 | Branches, pull requests and commit history on GitHub |

**Required total: 1.5**

## Optional

| Concept | Category | Points | Where it lives |
|---|---|---|---|
| Containerization with Docker | Engineering Practices | 0.5 | `Dockerfile`, `docker-compose.yml` |
| Scheduled jobs / cron | System & Integration | 0.3 | `src/jobs/reminderJob.js` |
| Filtering, ordering, grouping | SQL (Postgres) | 0.2 | `src/services/expenseService.js`, `src/services/balanceService.js` |

**Optional total: 1.0**

Backup (built in, not claimed because this viva is full): Transactions (optional, 0.2) in `src/services/expenseService.js`.

## Total points

**1.5 required + 1.0 optional = 2.5**
