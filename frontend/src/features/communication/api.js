import { profileAccountId, profileCache, profileKey } from "../profiles/utils/profileCache.js";

export function createCommunicationApi({ fetchImpl, timeoutMs = 20000 } = {}) {
  const uuid = value => typeof value === "string" && /^[a-f0-9-]{36}$/i.test(value);
  const date = value => typeof value === "string" && /^\d{4}-\d{2}-\d{2}T/.test(value) && Number.isFinite(Date.parse(value));
  const fileShape = value => uuid(value?.id) && typeof value.filename === "string" && typeof value.downloadUrl === "string" && /^\/api\/v1\/orders\/[a-f0-9-]{36}\/attachments\/[a-f0-9-]{36}\/download$/i.test(value.downloadUrl);
  const messageShape = value => uuid(value?.id) && Number.isSafeInteger(value.sequence) && value.sequence > 0 && typeof value.text === "string" && date(value.createdAt) && uuid(value.sender?.id) && typeof value.sender.displayName === "string" && Array.isArray(value.attachments) && value.attachments.every(fileShape);
  const orderShape = value => uuid(value?.id) && ["PROJECT", "SERVICE"].includes(value.source) && ["AWAITING_PAYMENT", "IN_PROGRESS", "DELIVERED", "REVISION_REQUESTED", "COMPLETED", "CANCELLED"].includes(value.status) && uuid(value.clientId) && uuid(value.studentId) && date(value.createdAt);
  const checked = async (promise, predicate) => {
    const result = await promise;
    return result.ok && !predicate(result.data) ? { ok: false, status: 502, code: "INVALID_RESPONSE" } : result;
  };
  async function request(path, { method = "GET", body, file, key, signal } = {}) {
    const controller = new AbortController();
    const abort = () => controller.abort();
    signal?.addEventListener("abort", abort, { once: true });
    if (signal?.aborted) controller.abort();
    const timer = setTimeout(abort, file ? 35000 : timeoutMs);
    try {
      const response = await (fetchImpl ?? globalThis.fetch)(`/api/v1${path}`, {
        method, credentials: "same-origin", cache: "no-store", signal: controller.signal,
        headers: { Accept: "application/json", ...(key ? { "Idempotency-Key": key } : {}),
          ...(file ? { "Content-Type": file.type, "X-File-Name": encodeURIComponent(file.name) } : body === undefined ? {} : { "Content-Type": "application/json" }) },
        ...(file ? { body: file } : body === undefined ? {} : { body: JSON.stringify(body) }),
      });
      const data = await response.json().catch(() => null);
      if (response.ok && data && typeof data === "object") return { ok: true, data };
      return { ok: false, status: response.status, code: data?.error?.code ?? "SERVER_ERROR" };
    } catch { return { ok: false, status: 0, code: "NETWORK_ERROR" }; }
    finally { clearTimeout(timer); signal?.removeEventListener("abort", abort); }
  }
  const order = id => `/orders/${encodeURIComponent(id)}`;
  return {
    order: (id, signal) => checked(request(order(id), { signal }), body => orderShape(body.data)),
    orders: (page = 1, signal) => checked(request(`/orders?page=${page}&pageSize=50`, { signal }), body => Array.isArray(body.data) && body.data.every(orderShape) && Number.isSafeInteger(body.meta?.totalPages)),
    messages: (id, after = 0, signal) => checked(request(`${order(id)}/messages?after=${after}`, { signal }), body => Array.isArray(body.data) && body.data.every(messageShape) && Number.isSafeInteger(body.unreadCount)),
    send: (id, body, key) => checked(request(`${order(id)}/messages`, { method: "POST", body, key }), value => messageShape(value.data)),
    readMessages: (id, throughMessageId) => request(`${order(id)}/messages/read`, { method: "POST", body: { throughMessageId } }),
    upload: (id, file, key) => checked(request(`${order(id)}/attachments`, { method: "POST", file, key }), body => fileShape(body.data)),
    uploads: (id, signal) => checked(request(`${order(id)}/attachments`, { signal }), body => Array.isArray(body.data) && body.data.every(fileShape)),
    removeUpload: (id, attachmentId) => request(`${order(id)}/attachments/${encodeURIComponent(attachmentId)}`, { method: "DELETE" }),
    requirements: (id, signal) => checked(request(`${order(id)}/requirements`, { signal }), body => Array.isArray(body.data) && body.data.every(item => uuid(item?.id) && typeof item.note === "string" && date(item.createdAt))),
    saveRequirements: (id, note) => request(`${order(id)}/requirements`, { method: "POST", body: { note } }),
    deliveries: (id, signal) => checked(request(`${order(id)}/deliveries`, { signal }), body => Array.isArray(body.data) && body.data.every(item => uuid(item?.id) && typeof item.message === "string" && date(item.createdAt))),
    notifications: (cursor, signal) => checked(request(`/notifications${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ""}`, { signal }), body => Array.isArray(body.data) && Number.isSafeInteger(body.unreadCount) && body.data.every(item => uuid(item?.id) && typeof item.kind === "string" && date(item.createdAt) && (item.href === "/verify/pending" || /^\/orders\/[a-f0-9-]{36}$/i.test(item.href)))),
    unreadCount: signal => checked(request("/notifications/unread-count", { signal }), body => Number.isSafeInteger(body.unreadCount) && body.unreadCount >= 0),
    readNotification: id => request(`/notifications/${encodeURIComponent(id)}/read`, { method: "POST" }),
    preferences: signal => checked(request("/notifications/preferences", { signal }), body => !!body.data && typeof body.data === "object" && !Array.isArray(body.data) && Object.values(body.data).every(value => typeof value === "boolean")),
    savePreferences: async body => {
      const owner = profileAccountId();
      const result = await checked(request("/notifications/preferences", { method: "PATCH", body }), value => !!value.data && typeof value.data === "object" && Object.values(value.data).every(item => typeof item === "boolean"));
      if (result.ok && owner && owner === profileAccountId()) profileCache.invalidate(profileKey(owner, true));
      return result;
    },
  };
}
export const communicationApi = createCommunicationApi();
export function communicationError(result) {
  if (result?.status === 401) return "Your session has ended. Sign in again to continue.";
  if (result?.status === 403 || result?.status === 404) return "This content is unavailable or you do not have access.";
  if (result?.status === 409) return "This request changed. Refresh and try again.";
  if (result?.status === 413) return "Choose a file up to 10 MB.";
  if (result?.status === 415) return "Choose a PNG, JPEG, WebP, PDF or UTF-8 text file.";
  if (result?.status === 422) return "Check your message and attachments, then try again.";
  if (result?.status === 503) return "Communication is not available in this environment yet.";
  return "Could not save or load changes. Check your connection and try again.";
}
