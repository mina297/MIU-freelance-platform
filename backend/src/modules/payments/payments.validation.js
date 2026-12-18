const { validationError } = require("../projects/projects.validation");
const { egpToPiastres } = require("../../shared/money");
const { UUID } = require("../admin/admin.validation");
const { SCENARIOS } = require("./testProvider");

const KEY = /^[A-Za-z0-9_-]{8,100}$/;
const EVENT_TYPES = ["payment.succeeded", "payment.failed"];
const TRANSACTION_STATUSES = ["COMPLETED", "FAILED"];
const MAX_PAGE_SIZE = 100;

const isObject = (v) => v && typeof v === "object" && !Array.isArray(v);

// The payable amount always comes from the order. A submitted amountEGP is only a
// check that the browser is showing the current price; it is never trusted.
function parseCheckoutInput(body, headerKey) {
  const input = isObject(body) ? body : {};
  const errors = [];
  const key = headerKey ?? input.idempotencyKey;
  if (typeof key !== "string" || !KEY.test(key)) errors.push({ field: "idempotencyKey", message: "Send an Idempotency-Key of 8 to 100 letters, digits, - or _." });
  if (typeof input.orderId !== "string" || !UUID.test(input.orderId)) errors.push({ field: "orderId", message: "orderId must be a valid id." });
  let amountPiastres;
  if (input.amountEGP !== undefined) {
    amountPiastres = egpToPiastres(input.amountEGP);
    if (amountPiastres === null) errors.push({ field: "amountEGP", message: "amountEGP must be a positive EGP amount with at most two decimals." });
  }
  if (input.testScenario !== undefined && !SCENARIOS.includes(input.testScenario)) errors.push({ field: "testScenario", message: `testScenario must be one of ${SCENARIOS.join(", ")}.` });
  if (errors.length) throw validationError(errors);
  return { orderId: input.orderId, idempotencyKey: key, amountPiastres, scenario: input.testScenario };
}

function parseProviderEvent(body) {
  const input = isObject(body) ? body : {};
  const errors = [];
  if (typeof input.eventId !== "string" || !input.eventId || input.eventId.length > 100) errors.push({ field: "eventId", message: "eventId is required." });
  if (!EVENT_TYPES.includes(input.type)) errors.push({ field: "type", message: `type must be one of ${EVENT_TYPES.join(", ")}.` });
  if (typeof input.providerRef !== "string" || !input.providerRef || input.providerRef.length > 100) errors.push({ field: "providerRef", message: "providerRef is required." });
  if (!Number.isSafeInteger(input.amountPiastres) || input.amountPiastres < 1) errors.push({ field: "amountPiastres", message: "amountPiastres must be a positive whole number." });
  if (errors.length) throw validationError(errors);
  return { eventId: input.eventId, type: input.type, providerRef: input.providerRef, amountPiastres: input.amountPiastres };
}

function parseTransactionQuery(query) {
  const errors = [];
  if (query.status !== undefined && !TRANSACTION_STATUSES.includes(query.status)) errors.push({ field: "status", message: `status must be one of ${TRANSACTION_STATUSES.join(", ")}.` });
  if (query.orderId !== undefined && !UUID.test(String(query.orderId))) errors.push({ field: "orderId", message: "orderId must be a valid id." });
  const read = (field, fallback, max) => {
    if (query[field] === undefined) return fallback;
    const n = Number(query[field]);
    if (!/^\d+$/.test(String(query[field])) || n < 1 || n > max) { errors.push({ field, message: `${field} must be a whole number from 1 to ${max}.` }); return fallback; }
    return n;
  };
  const page = read("page", 1, 100000);
  const pageSize = read("pageSize", 20, MAX_PAGE_SIZE);
  if (errors.length) throw validationError(errors);
  return { status: query.status, orderId: query.orderId, page, pageSize };
}

module.exports = { parseCheckoutInput, parseProviderEvent, parseTransactionQuery };
