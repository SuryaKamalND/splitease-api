const AppError = require('../utils/AppError');
const { mapPgError } = require('../utils/pgErrorMap');
const env = require('../config/env');

// Centralized error handler. Must be registered LAST in app.js.
// Express recognises it as an error handler because it has 4 arguments.
// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  // Malformed JSON body from express.json()
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: { message: 'Request body is not valid JSON' } });
  }

  if (err instanceof AppError) {
    const body = { error: { message: err.message } };
    if (err.details) body.error.details = err.details;
    return res.status(err.statusCode).json(body);
  }

  const pg = mapPgError(err);
  if (pg) {
    return res.status(pg.status).json({ error: { message: pg.message, detail: err.detail } });
  }

  // Unknown error: log everything, but don't leak internals to the client in production.
  console.error(err);
  const body = { error: { message: 'Internal server error' } };
  if (env.NODE_ENV === 'development') body.error.stack = err.stack;
  return res.status(500).json(body);
}

module.exports = errorHandler;
