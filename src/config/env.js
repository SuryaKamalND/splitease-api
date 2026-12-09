// Reads configuration from environment variables (.env locally, env_file in Docker).
// Secrets never live in code: see .env.example for the list of variables.
require('dotenv').config({ quiet: true });

function required(name) {
  const value = process.env[name];
  if (!value) {
    // Fail fast: better to crash at startup than to run half-configured.
    throw new Error(`Missing required environment variable: ${name} (see .env.example)`);
  }
  return value;
}

const env = {
  PORT: Number(process.env.PORT || 3000),
  NODE_ENV: process.env.NODE_ENV || 'development',
  DATABASE_URL: required('DATABASE_URL'),
  REMINDER_CRON: process.env.REMINDER_CRON || '0 21 * * *',
  REMINDER_MIN_PAISE: Number(process.env.REMINDER_MIN_PAISE || 100),
};

module.exports = env;
