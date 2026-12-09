const AppError = require('../utils/AppError');

/**
 * Validates req.body against simple rules BEFORE the controller runs.
 * Collects every problem (not just the first) and returns 400 with the list.
 *
 * rule = { field, type: 'string'|'integer'|'email'|'date'|'intArray', required, min, max, minLength, maxLength }
 */
function validateBody(rules) {
  return (req, res, next) => {
    const body = req.body || {};
    const problems = [];

    for (const rule of rules) {
      const value = body[rule.field];
      const missing = value === undefined || value === null || value === '';

      if (missing) {
        if (rule.required) problems.push(`${rule.field} is required`);
        continue;
      }

      switch (rule.type) {
        case 'string':
        case 'email':
          if (typeof value !== 'string') {
            problems.push(`${rule.field} must be a string`);
            break;
          }
          if (rule.minLength && value.trim().length < rule.minLength) problems.push(`${rule.field} must be at least ${rule.minLength} characters`);
          if (rule.maxLength && value.length > rule.maxLength) problems.push(`${rule.field} must be at most ${rule.maxLength} characters`);
          if (rule.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) problems.push(`${rule.field} must be a valid email`);
          break;

        case 'integer':
          if (!Number.isInteger(value)) {
            problems.push(`${rule.field} must be an integer`);
            break;
          }
          if (rule.min !== undefined && value < rule.min) problems.push(`${rule.field} must be >= ${rule.min}`);
          if (rule.max !== undefined && value > rule.max) problems.push(`${rule.field} must be <= ${rule.max}`);
          break;

        case 'date':
          if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(value))) {
            problems.push(`${rule.field} must be a date like 2026-12-09`);
          }
          break;

        case 'intArray':
          if (!Array.isArray(value) || value.length === 0) {
            problems.push(`${rule.field} must be a non-empty array`);
          } else if (!value.every((v) => Number.isInteger(v) && v > 0)) {
            problems.push(`${rule.field} must contain positive integer ids`);
          } else if (new Set(value).size !== value.length) {
            problems.push(`${rule.field} must not contain duplicates`);
          }
          break;

        default:
          break;
      }
    }

    if (problems.length > 0) {
      return next(new AppError(400, 'Invalid request body', problems));
    }
    next();
  };
}

module.exports = validateBody;
