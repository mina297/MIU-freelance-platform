const { validationError } = require("../projects/projects.validation");

const MAX_COMMENT = 2000;
const MAX_PAGE_SIZE = 50;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Only rating and comment are read from the body: order, reviewer, student and status
// always come from the session and the order itself.
function parseReviewInput(body) {
  const input = body && typeof body === "object" && !Array.isArray(body) ? body : {};
  const errors = [];
  if (!Number.isInteger(input.rating) || input.rating < 1 || input.rating > 5) {
    errors.push({ field: "rating", message: "rating must be a whole number from 1 to 5." });
  }
  let comment = "";
  if (input.comment !== undefined && input.comment !== null) {
    if (typeof input.comment !== "string" || input.comment.trim().length > MAX_COMMENT) {
      errors.push({ field: "comment", message: `comment must be text of at most ${MAX_COMMENT} characters.` });
    } else {
      comment = input.comment.trim();
    }
  }
  if (errors.length) throw validationError(errors);
  return { rating: input.rating, comment };
}

function parseInteger(value, field, { min, max, fallback }) {
  if (value === undefined) return fallback;
  if (!/^\d+$/.test(String(value)) || Number(value) < min || Number(value) > max) {
    throw validationError([{ field, message: `${field} must be a whole number between ${min} and ${max}.` }]);
  }
  return Number(value);
}

function parseListQuery(query) {
  return {
    page: parseInteger(query.page, "page", { min: 1, max: 100000, fallback: 1 }),
    pageSize: parseInteger(query.pageSize, "pageSize", { min: 1, max: MAX_PAGE_SIZE, fallback: 10 }),
  };
}

module.exports = { MAX_COMMENT, UUID, parseReviewInput, parseListQuery };
