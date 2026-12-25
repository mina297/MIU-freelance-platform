const { AppError } = require("../shared/errors");
const { isInvalidTextError } = require("../shared/databaseErrors");

function notFoundHandler(req, res, next) {
  next(new AppError(404, "NOT_FOUND", "Resource not found."));
}

// Express recognises error middleware by its four-argument signature.
// eslint-disable-next-line no-unused-vars
function errorHandler(error, req, res, next) {
  let { status, code, message, details } = error;

  if (!(error instanceof AppError)) {
    if (error.type === "entity.parse.failed") {
      status = 400;
      code = "INVALID_JSON";
      message = "Request body is not valid JSON.";
    } else if (error.type === "entity.too.large") {
      status = 413;
      code = "PAYLOAD_TOO_LARGE";
      message = "Request body is too large.";
    } else if (error.type === "charset.unsupported" || error.type === "encoding.unsupported") {
      status = 415;
      code = "UNSUPPORTED_MEDIA_TYPE";
      message = "Send uncompressed UTF-8 JSON.";
    } else if (error instanceof URIError || isInvalidTextError(error)) {
      status = 400;
      code = "INVALID_REQUEST";
      message = "The request contains characters that are not supported.";
    } else {
      // Never expose internals or request data for unexpected failures.
      console.error(`Unhandled error: ${error.name}`);
      status = 500;
      code = "INTERNAL_ERROR";
      message = "Something went wrong.";
    }
    details = [];
  }

  res.status(status).json({ error: { code, message, details } });
}

module.exports = { notFoundHandler, errorHandler };
