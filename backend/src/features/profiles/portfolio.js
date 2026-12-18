const MAX_ITEMS = 12;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const IMAGE_TYPES = Object.freeze({ "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" });

// Identifies the real format from the file's first bytes; a declared Content-Type or a
// file name alone is never trusted.
function sniffImageType(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) return null;
  if (buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return "image/jpeg";
  if (buffer.subarray(0, 4).toString("latin1") === "RIFF" && buffer.subarray(8, 12).toString("latin1") === "WEBP") return "image/webp";
  return null;
}

function validatePortfolioItem(input, { partial = false } = {}) {
  const errors = {};
  if (!input || typeof input !== "object" || Array.isArray(input) ||
      Object.keys(input).some(key => !["title", "description"].includes(key)))
    return { ok: false, errors: { form: "Send only a title and an optional description." } };
  const data = {};
  if (!partial || "title" in input) {
    if (typeof input.title !== "string" || !input.title.trim() || input.title.trim().length > 120)
      errors.title = "Enter a title of up to 120 characters.";
    else data.title = input.title.trim();
  }
  if ("description" in input) {
    if (typeof input.description !== "string" || input.description.length > 500)
      errors.description = "Use up to 500 characters.";
    else data.description = input.description.trim();
  }
  if (!partial && !("description" in input)) data.description = "";
  if (partial && !Object.keys(input).length) errors.form = "Send a title or description to change.";
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, data };
}

const presentOwn = item => ({ id: item.id, title: item.title, description: item.description ?? "",
  hasImage: !!item.file && !item.file.deletedAt, mediaType: item.file?.mediaType ?? null, size: item.file?.size ?? null,
  imageUrl: item.file && !item.file.deletedAt ? `/api/v1/portfolio/${item.id}/image` : null, createdAt: item.createdAt });
const presentPublic = item => ({ id: item.id, title: item.title, description: item.description ?? "",
  imageUrl: `/api/v1/portfolio/${item.id}/image` });

module.exports = { MAX_ITEMS, MAX_IMAGE_BYTES, IMAGE_TYPES, sniffImageType, validatePortfolioItem, presentOwn, presentPublic };
