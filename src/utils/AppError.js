// An expected error with an HTTP status code (404, 403, 409 ...).
// Services throw these; errorHandler turns them into JSON responses.
class AppError extends Error {
  constructor(statusCode, message, details) {
    super(message);
    this.statusCode = statusCode;
    this.details = details;
  }
}

module.exports = AppError;
