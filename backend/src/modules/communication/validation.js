const { AppError } = require("../../shared/errors");
const { UUID } = require("../../shared/authorization");
const { sniffImageType } = require("../../features/profiles/portfolio");
const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;
function invalid(message) { return new AppError(422, "VALIDATION_ERROR", message); }
function requestKey(value) {
  if (typeof value !== "string" || !/^[A-Za-z0-9_-]{8,100}$/.test(value)) throw invalid("Send an Idempotency-Key of 8 to 100 letters, digits, dashes or underscores.");
  return value;
}
function messageInput(value) {
  if (!value || typeof value !== "object" || Array.isArray(value) || Object.keys(value).some(key => !["text", "attachmentIds"].includes(key))) throw invalid("Send message text and attachment IDs only.");
  if (typeof value.text !== "string" || !value.text.trim() || value.text.length > 2000) throw invalid("Write a message of up to 2000 characters.");
  const ids = value.attachmentIds ?? [];
  if (!Array.isArray(ids) || ids.length > 3 || new Set(ids).size !== ids.length || ids.some(id => !UUID.test(id))) throw invalid("Choose up to three uploaded attachments without duplicates.");
  return { text: value.text.trim(), attachmentIds: ids };
}
function attachmentInput({ filename, mediaType, body }) {
  if (typeof filename !== "string") throw invalid("Send a file name.");
  try { filename = decodeURIComponent(filename); } catch { throw invalid("Send a valid file name."); }
  if (typeof filename !== "string" || !filename.trim() || filename.length > 120 || /[\x00-\x1f\x7f/\\]/.test(filename)) throw invalid("Use a file name of up to 120 characters without path separators.");
  if (!Buffer.isBuffer(body) || !body.length || body.length > MAX_ATTACHMENT_BYTES) throw invalid("Choose a file up to 10 MB.");
  const imageType = sniffImageType(body);
  const pdf = mediaType === "application/pdf" && body.subarray(0, 5).toString("ascii") === "%PDF-";
  let text = false;
  if (mediaType === "text/plain") {
    try { new TextDecoder("utf-8", { fatal: true }).decode(body); text = !body.includes(0); } catch { /* Unsupported binary file. */ }
  }
  if (!(imageType && imageType === mediaType) && !pdf && !text) throw new AppError(415, "UNSUPPORTED_FILE", "Choose a PNG, JPEG, WebP, PDF or UTF-8 text file.");
  return { filename: filename.trim(), mediaType, body };
}
module.exports = { MAX_ATTACHMENT_BYTES, requestKey, messageInput, attachmentInput };
