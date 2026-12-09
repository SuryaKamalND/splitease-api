const env = require('./config/env');
const app = require('./app');
const { startReminderJob } = require('./jobs/reminderJob');

app.listen(env.PORT, () => {
  console.log(`SplitEase API listening on http://localhost:${env.PORT}`);
  startReminderJob();
});
