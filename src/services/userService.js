const { pool } = require('../db/pool');

async function createUser({ name, email }) {
  // Parameterized query ($1, $2): user input is never concatenated into SQL.
  // A duplicate email raises Postgres error 23505 -> errorHandler turns it into 409.
  const { rows } = await pool.query(
    `INSERT INTO users (name, email) VALUES ($1, $2)
     RETURNING id, name, email, created_at`,
    [name.trim(), email.trim().toLowerCase()]
  );
  return toUser(rows[0]);
}

// Reminders created by the nightly cron job, JOINed with the group name.
async function getMyReminders(userId) {
  const { rows } = await pool.query(
    `SELECT r.id, r.group_id, g.name AS group_name, r.owed_paise, r.reminder_date
     FROM reminders r
     JOIN groups g ON g.id = r.group_id
     WHERE r.user_id = $1
     ORDER BY r.reminder_date DESC, g.name ASC`,
    [userId]
  );
  return rows.map((r) => ({
    id: r.id,
    groupId: r.group_id,
    groupName: r.group_name,
    owedPaise: r.owed_paise,
    reminderDate: r.reminder_date,
  }));
}

function toUser(row) {
  return { id: row.id, name: row.name, email: row.email, createdAt: row.created_at };
}

module.exports = { createUser, getMyReminders };
