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

const CATEGORIES = Object.freeze(["Branding", "Digital Design", "Illustration", "Packaging", "Web Development", "UI Design", "Other"]);
const FIELDS = ["title", "category", "summary", "monthLabel", "description", "tools"];

// Same limits as the profile screen's form, so a value accepted there is accepted here.
function validatePortfolioItem(input, { partial = false } = {}) {
  const errors = {};
  if (!input || typeof input !== "object" || Array.isArray(input) || Object.keys(input).some(key => !FIELDS.includes(key)))
    return { ok: false, errors: { form: "Send only portfolio item fields." } };
  const data = {};
  const has = key => key in input;
  const text = (key, min, max, message, { optional = false } = {}) => {
    if (!has(key)) { if (!partial && !optional) errors[key] = message; return; }
    const value = input[key];
    if (typeof value !== "string" || value.trim().length < min || value.trim().length > max) errors[key] = message;
    else data[key] = value.trim();
  };
  text("title", 3, 80, "Title must be 3 to 80 characters.");
  text("summary", 20, 400, "Summary must be 20 to 400 characters.");
  text("monthLabel", 0, 20, "Keep the month label under 20 characters.", { optional: true });
  text("description", 0, 2000, "Use up to 2000 characters.", { optional: true });
  if (has("category")) {
    if (!CATEGORIES.includes(input.category)) errors.category = "Choose one of the listed categories.";
    else data.category = input.category;
  } else if (!partial) errors.category = "Category is required.";
  if (has("tools")) {
    if (!Array.isArray(input.tools) || input.tools.length > 10 ||
        input.tools.some(tool => typeof tool !== "string" || !tool.trim() || tool.trim().length > 40))
      errors.tools = "Use up to 10 short tool names.";
    else data.tools = [...new Set(input.tools.map(tool => tool.trim()))];
  }
  if (partial && !Object.keys(input).length) errors.form = "Send at least one field to change.";
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, data };
}

const common = item => ({ id: item.id, title: item.title, category: item.category ?? "Other", summary: item.summary ?? "",
  monthLabel: item.monthLabel ?? "", description: item.description ?? "", tools: Array.isArray(item.tools) ? item.tools : [] });
const presentOwn = item => ({ ...common(item),
  hasImage: !!item.file && !item.file.deletedAt, mediaType: item.file?.mediaType ?? null, size: item.file?.size ?? null,
  imageUrl: item.file && !item.file.deletedAt ? `/api/v1/portfolio/${item.id}/image` : null, createdAt: item.createdAt });
const presentPublic = item => ({ ...common(item), imageUrl: `/api/v1/portfolio/${item.id}/image` });

module.exports = { CATEGORIES, MAX_ITEMS, MAX_IMAGE_BYTES, IMAGE_TYPES, sniffImageType, validatePortfolioItem, presentOwn, presentPublic };
