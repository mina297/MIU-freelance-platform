import {
  profileCache,
  portfolioKey,
  profileAccountId,
} from "./profileCache.js";
const IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp"];
export const PORTFOLIO_IMAGE_TYPES = IMAGE_TYPES;
export const PORTFOLIO_IMAGE_MAX_BYTES = 5 * 1024 * 1024;
const FAILED = {
  ok: false,
  errors: { form: "Unable to complete the request. Try again later." },
};

export async function profileMediaRequest(
  path,
  { method = "GET", json, raw, type } = {},
) {
  try {
    const response = await fetch(`/api/v1${path}`, {
      method,
      credentials: "same-origin",
      cache: "no-store",
      headers:
        json !== undefined
          ? { "Content-Type": "application/json" }
          : raw
            ? { "Content-Type": type }
            : {},
      ...(json !== undefined
        ? { body: JSON.stringify(json) }
        : raw
          ? { body: raw }
          : {}),
      signal: AbortSignal.timeout(raw ? 45000 : 15000),
    });
    const data = await response.json().catch(() => null);
    if (response.ok && data?.ok === true) return data;
    return data?.errors && typeof data.errors === "object"
      ? { ok: false, status: response.status, errors: data.errors }
      : { ...FAILED, status: response.status };
  } catch {
    return FAILED;
  }
}
const request = profileMediaRequest;

/** Maps a backend portfolio item to the shape the gallery and modal render. */
export function toUiItem(item, studentId, revision = Date.now()) {
  return {
    id: item.id,
    studentId,
    title: item.title,
    category: item.category,
    monthLabel: item.monthLabel,
    summary: item.summary,
    description: item.description,
    tools: Array.isArray(item.tools) ? item.tools : [],
    imageSrc: item.imageUrl ? `${item.imageUrl}?v=${revision}` : null,
    imageAlt: `Preview for ${item.title}`,
    completedAt:
      typeof item.createdAt === "string" ? item.createdAt.slice(0, 10) : "",
  };
}

/** The signed-in student's own items (including ones without an image yet). */
export async function fetchOwnPortfolio(studentId) {
  const read = async () => {
    const result = await request("/users/me/portfolio");
    return result.ok && !Array.isArray(result.items) ? FAILED : result;
  };
  const result =
    studentId === profileAccountId()
      ? await profileCache.read(portfolioKey(studentId, true), read)
      : await read();
  return result.ok && Array.isArray(result.items)
    ? { ok: true, items: result.items.map((item) => toUiItem(item, studentId)) }
    : result;
}

/** Items visitors may see: only published students' items that have images. */
export async function fetchPublicPortfolio(studentId) {
  const result = await profileCache.read(portfolioKey(studentId), async () => {
    const result = await request(
      `/profiles/${encodeURIComponent(studentId)}/portfolio`,
    );
    return result.ok && !Array.isArray(result.items) ? FAILED : result;
  });
  return result.ok && Array.isArray(result.items)
    ? { ok: true, items: result.items.map((item) => toUiItem(item, studentId)) }
    : result.status === 404
      ? { ok: true, items: [] }
      : result;
}

export function saveProfilePhoto(file) {
  if (
    file &&
    (!IMAGE_TYPES.includes(file.type) || file.size < 1 || file.size > 2_000_000)
  )
    return Promise.resolve({
      ok: false,
      errors: { form: "Choose a PNG, JPG or WebP image up to 2 MB." },
    });
  return request(
    "/users/me/profile/image",
    file ? { method: "PUT", raw: file, type: file.type } : { method: "DELETE" },
  );
}

function toServerFields(item) {
  return {
    title: item.title,
    category: item.category,
    summary: item.summary,
    monthLabel: item.monthLabel ?? "",
    // The form copies the summary into an empty description; do not store the duplicate.
    description:
      item.description === item.summary ? "" : (item.description ?? ""),
    tools: item.tools ?? [],
  };
}

/** Creates or updates an item, then uploads a newly chosen image. */
export async function savePortfolioItem(item, { existingId } = {}) {
  const file = item.imageFile;
  if (
    file &&
    (!IMAGE_TYPES.includes(file.type) || file.size > PORTFOLIO_IMAGE_MAX_BYTES)
  )
    return {
      ok: false,
      errors: { form: "Choose a PNG, JPG or WebP image up to 5 MB." },
    };
  const saved = existingId
    ? await request(`/users/me/portfolio/${encodeURIComponent(existingId)}`, {
        method: "PATCH",
        json: toServerFields(item),
      })
    : await request("/users/me/portfolio", {
        method: "POST",
        json: toServerFields(item),
      });
  if (!saved.ok) return saved;
  invalidatePortfolio();
  const id = existingId ?? saved.item.id;
  if (!file && !(existingId && item.imageCleared)) return { ok: true, id };
  const uploaded = await request(
    `/users/me/portfolio/${encodeURIComponent(id)}/image`,
    file ? { method: "PUT", raw: file, type: file.type } : { method: "DELETE" },
  );
  invalidatePortfolio();
  return uploaded.ok
    ? { ok: true, id }
    : { ok: false, id, imageFailed: true, errors: uploaded.errors };
}

export function deleteRemotePortfolioItem(id) {
  return request(`/users/me/portfolio/${encodeURIComponent(id)}`, {
    method: "DELETE",
  }).then((result) => {
    if (result.ok) invalidatePortfolio();
    return result;
  });
}

export function invalidatePortfolio() {
  const id = profileAccountId();
  if (!id) return;
  profileCache.invalidate(portfolioKey(id, true));
  profileCache.invalidate(portfolioKey(id));
}
export function getCachedPortfolio(id, own) {
  if (own && id !== profileAccountId()) return null;
  const result = profileCache.peek(portfolioKey(id, own));
  return result?.ok ? result.items.map((item) => toUiItem(item, id)) : null;
}
