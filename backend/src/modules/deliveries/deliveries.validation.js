const { validationError } = require("../projects/projects.validation");

const LIMITS = { note: 2000, message: 5000, reason: 2000 };

// Reads one required text field from the request body. Only that field is used, so a body
// can never set the order, author or status.
function parseText(body, field, { max }) {
  const value = body && typeof body === "object" && !Array.isArray(body) ? body[field] : undefined;
  const text = typeof value === "string" ? value.trim() : "";
  if (!text || text.length > max) {
    throw validationError([{ field, message: `${field} is required and must be at most ${max} characters.` }]);
  }
  return text;
}

module.exports = {
  LIMITS,
  parseNote: (body) => parseText(body, "note", { max: LIMITS.note }),
  parseDeliveryMessage: (body) => parseText(body, "message", { max: LIMITS.message }),
  parseRevisionReason: (body) => parseText(body, "reason", { max: LIMITS.reason }),
};
