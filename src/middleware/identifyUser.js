const { pool } = require('../db/pool');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');

// Reads the X-User-Id header, loads that user and attaches it as req.user.
// (v1 keeps auth simple on purpose; swapping this for JWT later only changes this file.)
const identifyUser = asyncHandler(async (req, res, next) => {
  const raw = req.header('X-User-Id');
  const userId = Number(raw);
  if (!raw || !Number.isInteger(userId) || userId <= 0) {
    throw new AppError(401, 'Send your user id in the X-User-Id header');
  }

  const { rows } = await pool.query('SELECT id, name, email FROM users WHERE id = $1', [userId]);
  if (rows.length === 0) {
    throw new AppError(401, 'Unknown user');
  }

  req.user = rows[0];
  next();
});

module.exports = identifyUser;
