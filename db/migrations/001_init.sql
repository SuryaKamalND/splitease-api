-- SplitEase schema
-- Money is always stored as integer paise (₹1 = 100 paise) to avoid floating-point errors.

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
  PRIMARY KEY (group_id, user_id)                 -- composite PK: a user can join a group only once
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

-- many-to-many: expenses <-> users (who shares each expense, and how much)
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
  UNIQUE (user_id, group_id, reminder_date)       -- running the cron job twice never duplicates
);

-- Indexes on foreign-key columns that are used in JOINs and WHERE filters
CREATE INDEX idx_expenses_group      ON expenses(group_id);
CREATE INDEX idx_expenses_paid_by    ON expenses(paid_by);
CREATE INDEX idx_splits_user         ON expense_splits(user_id);
CREATE INDEX idx_settlements_group   ON settlements(group_id);
CREATE INDEX idx_members_user        ON group_members(user_id);
