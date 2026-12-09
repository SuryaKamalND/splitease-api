const { Pool, types } = require('pg');
const env = require('../config/env');

// Return DATE columns (type id 1082) as plain 'YYYY-MM-DD' strings instead of
// JS Date objects, so timezones can't shift a date by one day.
types.setTypeParser(1082, (value) => value);

// One shared connection pool for the whole app.
const pool = new Pool({ connectionString: env.DATABASE_URL });

pool.on('error', (err) => {
  console.error('Unexpected Postgres pool error:', err.message);
});

/**
 * Runs fn(client) inside a transaction.
 * Either every query inside succeeds (COMMIT) or none of them are kept (ROLLBACK).
 */
async function withTransaction(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

module.exports = { pool, withTransaction };
