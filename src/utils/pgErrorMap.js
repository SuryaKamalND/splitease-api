// Maps PostgreSQL error codes to HTTP status codes in ONE place.
// https://www.postgresql.org/docs/current/errcodes-appendix.html
const PG_ERRORS = {
  '23505': { status: 409, message: 'Already exists' },                    // unique_violation
  '23503': { status: 400, message: 'Referenced record does not exist' },  // foreign_key_violation
  '23514': { status: 400, message: 'Value breaks a database rule' },      // check_violation
  '22P02': { status: 400, message: 'Invalid value format' },              // invalid_text_representation
};

function mapPgError(err) {
  return err && err.code ? PG_ERRORS[err.code] : undefined;
}

module.exports = { mapPgError };
