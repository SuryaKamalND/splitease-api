// Runs the reminder job once, right now (for demos and testing):
//   npm run reminders:now
//   docker compose exec api npm run reminders:now
const { runReminderJob } = require('./reminderJob');
const { pool } = require('../db/pool');

runReminderJob().finally(() => pool.end());
