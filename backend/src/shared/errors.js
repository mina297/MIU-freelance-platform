// Operational error with a stable machine-readable code. Services throw these;
// the central error handler turns them into the documented error response.
class AppError extends Error {
  constructor(status, code, message, details = []) {
    super(message);
    this.name = "AppError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

module.exports = { AppError };
