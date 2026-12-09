const { pool } = require('../db/pool');
const env = require('../config/env');
const { getGroupBalances } = require('./balanceService');

/**
 * Creates today's reminders for everyone who owes more than REMINDER_MIN_PAISE.
 * ON CONFLICT DO NOTHING + the UNIQUE (user_id, group_id, reminder_date) constraint
 * make this idempotent: running it twice on the same day creates no duplicates.
 * Returns how many NEW reminders were inserted.
 */
async function createRemindersForAllGroups() {
  const { rows: groups } = await pool.query('SELECT id FROM groups ORDER BY id');
  let created = 0;

  for (const group of groups) {
    const balances = await getGroupBalances(group.id);
    for (const b of balances) {
      if (b.netPaise < -env.REMINDER_MIN_PAISE) {
        const result = await pool.query(
          `INSERT INTO reminders (user_id, group_id, owed_paise)
           VALUES ($1, $2, $3)
           ON CONFLICT (user_id, group_id, reminder_date) DO NOTHING`,
          [b.userId, group.id, -b.netPaise]
        );
        created += result.rowCount;
      }
    }
  }

  return { groupsChecked: groups.length, remindersCreated: created };
}

module.exports = { createRemindersForAllGroups };
