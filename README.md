# SplitEase: Group Expense Splitter API

Track shared expenses in a group (hostel, trip, project team), split them equally, see who owes whom, record settlements, and get nightly reminders.

**Stack:** Node.js 20 · Express · PostgreSQL 16 · `pg` (raw SQL) · `node-cron` · Docker Compose

Docs: [PRD.md](PRD.md) · [HLD.md](HLD.md) · [LLD.md](LLD.md)

---

## Run it (Docker, recommended)

```bash
cp .env.example .env          # then change POSTGRES_PASSWORD (and the same password in DATABASE_URL)
docker compose up --build
```

- API: http://localhost:3000/api/health → `{ "status": "ok", "db": "up" }`
- The database schema in `db/migrations/001_init.sql` is applied automatically the first time the `db` container starts.
- To reset the database completely: `docker compose down -v` (deletes the volume).

## Run the API without Docker for the API (dev mode)

Start only Postgres in Docker, run the API locally with auto-reload:

```bash
docker compose up -d db
# in .env set: DATABASE_URL=postgres://splitease:<password>@localhost:5432/splitease
npm install
npm run dev
```

## Try it

Import `postman/SplitEase.postman_collection.json` into Postman or Thunder Client and run the requests top to bottom. Or with curl:

```bash
# 1. register two users
curl -X POST localhost:3000/api/users -H "Content-Type: application/json" -d '{"name":"Surya","email":"surya@example.com"}'
curl -X POST localhost:3000/api/users -H "Content-Type: application/json" -d '{"name":"Ravi","email":"ravi@example.com"}'

# 2. user 1 creates a group and adds user 2
curl -X POST localhost:3000/api/groups -H "X-User-Id: 1" -H "Content-Type: application/json" -d '{"name":"Goa Trip"}'
curl -X POST localhost:3000/api/groups/1/members -H "X-User-Id: 1" -H "Content-Type: application/json" -d '{"userId":2}'

# 3. user 1 pays ₹1,200 for dinner, split between both
curl -X POST localhost:3000/api/groups/1/expenses -H "X-User-Id: 1" -H "Content-Type: application/json" -d '{"description":"Dinner","amountPaise":120000,"splitBetween":[1,2]}'

# 4. balances: Ravi -60000 (owes ₹600), Surya +60000
curl localhost:3000/api/groups/1/balances -H "X-User-Id: 1"

# 5. run the reminder job now instead of waiting for 9 PM
docker compose exec api npm run reminders:now
curl localhost:3000/api/users/me/reminders -H "X-User-Id: 2"
```

All money is in **paise** (₹1 = 100 paise).

## API

All routes except `POST /api/users` and `GET /api/health` need an `X-User-Id` header.

| Method | Path | What it does |
|---|---|---|
| POST | `/api/users` | Register `{ name, email }` |
| GET | `/api/users/me` | My profile |
| GET | `/api/users/me/reminders` | Reminders created by the nightly job |
| POST | `/api/groups` | Create group `{ name }` (you become a member) |
| GET | `/api/groups` | My groups |
| GET | `/api/groups/:groupId` | Group with members |
| POST | `/api/groups/:groupId/members` | Add member `{ userId }` (creator only) |
| POST | `/api/groups/:groupId/expenses` | Add expense `{ description, amountPaise, splitBetween: [ids], spentOn? }` |
| GET | `/api/groups/:groupId/expenses` | List; filters `?paidBy=&from=&to=&sort=date_desc\|date_asc\|amount_desc\|amount_asc` |
| DELETE | `/api/groups/:groupId/expenses/:expenseId` | Delete (payer or creator) |
| GET | `/api/groups/:groupId/balances` | Net balance per member |
| POST | `/api/groups/:groupId/settlements` | Record "I paid back" `{ toUserId, amountPaise }` |
| GET | `/api/health` | API + DB status |

## Project structure

```
db/migrations/001_init.sql   tables, PK/FK, constraints, indexes
src/app.js                   middleware order + routes
src/middleware/              requestLogger, identifyUser, requireMember, validateBody, notFound, errorHandler
src/routes/ → controllers/ → services/   (services hold all SQL)
src/jobs/reminderJob.js      nightly cron job
Dockerfile, docker-compose.yml
```
