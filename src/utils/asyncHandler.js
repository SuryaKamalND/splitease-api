// Wraps an async route handler so a rejected promise is passed to next(err)
// and reaches the centralized errorHandler instead of crashing the request.
const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

module.exports = asyncHandler;
