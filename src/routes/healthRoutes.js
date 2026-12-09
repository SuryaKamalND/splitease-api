const express = require('express');
const { pool } = require('../db/pool');

const router = express.Router();

// GET /api/health -> 200 if the API and the database are up, 503 if the DB is unreachable.
router.get('/', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.status(200).json({ status: 'ok', db: 'up' });
  } catch (err) {
    res.status(503).json({ status: 'degraded', db: 'down' });
  }
});

module.exports = router;
