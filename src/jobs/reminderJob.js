const cron = require('node-cron');
const env = require('../config/env');
const { createRemindersForAllGroups } = require('../services/reminderService');

/**
 * Scheduled job: every night (REMINDER_CRON, default "0 21 * * *" = 9:00 PM)
 * create reminders for everyone who owes money.
 *
 * Cron format:  minute hour day-of-month month day-of-week
 *               0      21   *            *     *
 */
function startReminderJob() {
  if (!cron.validate(env.REMINDER_CRON)) {
    console.error(`reminderJob: invalid REMINDER_CRON "${env.REMINDER_CRON}", job not started`);
    return;
  }
  cron.schedule(env.REMINDER_CRON, runReminderJob);
  console.log(`reminderJob scheduled: "${env.REMINDER_CRON}"`);
}

async function runReminderJob() {
  const started = Date.now();
  try {
    const { groupsChecked, remindersCreated } = await createRemindersForAllGroups();
    console.log(`reminderJob: checked ${groupsChecked} groups, created ${remindersCreated} reminders in ${Date.now() - started}ms`);
    return { groupsChecked, remindersCreated };
  } catch (err) {
    // A failed job must never crash the API server.
    console.error('reminderJob failed:', err.message);
    return null;
  }
}

module.exports = { startReminderJob, runReminderJob };
