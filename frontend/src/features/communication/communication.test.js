import test from "node:test";
import assert from "node:assert/strict";
import { createCommunicationApi, communicationError } from "./api.js";
import { createNotificationStore } from "./notificationStore.js";
import { mapRemoteOrder, mergeMessages } from "./orderModel.js";
import { ar } from "../../i18n/messages.js";
import { profileCache, profileKey, setProfileAccount } from "../profiles/utils/profileCache.js";
const id = "11111111-1111-4111-8111-111111111111";
const other = "22222222-2222-4222-8222-222222222222";
const now = "2026-12-18T12:00:00.000Z";
const response = (status, data) => ({ status, ok: status >= 200 && status < 300, json: async () => data });
const deferred = () => { let resolve; const promise = new Promise(done => { resolve = done; }); return { promise, resolve }; };
const message = { id, sequence: 1, text: "<script>original text</script>", createdAt: now, sender: { id: other, displayName: "Fictional sender" }, attachments: [] };
const alert = { id, kind: "MESSAGE_RECEIVED", createdAt: now, readAt: null, href: `/orders/${other}` };
const notificationResult = { ok: true, data: { data: [alert], unreadCount: 1, nextCursor: null } };

test("message retries preserve their server key, original text and private cookie transport", async () => {
  const calls = [];
  const api = createCommunicationApi({ fetchImpl: async (url, init) => { calls.push({ url, init }); return response(201, { data: message, created: true }); } });
  const body = { text: message.text, attachmentIds: [] };
  assert.equal((await api.send(id, body, "same-intent-key")).ok, true);
  await api.send(id, body, "same-intent-key");
  assert.deepEqual(calls.map(call => call.init.headers["Idempotency-Key"]), ["same-intent-key", "same-intent-key"]);
  assert.equal(calls[0].init.credentials, "same-origin");
  assert.deepEqual(JSON.parse(calls[0].init.body), body);
  assert.equal(calls[0].url, `/api/v1/orders/${id}/messages`);
});

test("malformed successful replies and unsafe download/notification links fail without rendering them", async () => {
  const bad = createCommunicationApi({ fetchImpl: async () => response(200, {}) });
  assert.equal((await bad.messages(id)).ok, false);
  assert.equal((await bad.notifications()).ok, false);
  assert.equal((await bad.requirements(id)).ok, false);
  assert.equal((await bad.deliveries(id)).ok, false);
  const external = createCommunicationApi({ fetchImpl: async () => response(200, { data: [{ ...alert, href: "https://untrusted.example.test" }], unreadCount: 1 }) });
  assert.equal((await external.notifications()).code, "INVALID_RESPONSE");
  const raw = createCommunicationApi({ fetchImpl: async () => response(503, { error: { code: "FEATURE_UNAVAILABLE", message: "private SQL details" } }) });
  const result = await raw.messages(id); assert.equal(result.status, 503);
  assert.ok(!JSON.stringify(result).includes("private SQL"));
  assert.ok(communicationError(result).includes("not available"));
});

test("uploads send raw bytes, an encoded filename and a stable retry key", async () => {
  let captured;
  const api = createCommunicationApi({ fetchImpl: async (url, init) => { captured = { url, init }; return response(201, { data: { id, filename: "ملف.txt", downloadUrl: `/api/v1/orders/${other}/attachments/${id}/download` } }); } });
  const file = { name: "ملف.txt", type: "text/plain" };
  assert.equal((await api.upload(other, file, "stable-upload-key")).ok, true);
  assert.equal(captured.init.body, file);
  assert.equal(captured.init.headers["X-File-Name"], encodeURIComponent(file.name));
  assert.equal(captured.init.headers["Idempotency-Key"], "stable-upload-key");
});

test("request deadlines return recoverable errors", async () => {
  const api = createCommunicationApi({ timeoutMs: 10, fetchImpl: (url, init) => new Promise((resolve, reject) => init.signal.addEventListener("abort", () => reject(new Error("aborted")))) });
  assert.equal((await api.unreadCount()).code, "NETWORK_ERROR");
});

test("saved notification preferences invalidate the owner's cached settings without touching another account", async () => {
  setProfileAccount(id);
  profileCache.put(profileKey(id, true), { ok: true, old: true });
  const waiting = deferred();
  const api = createCommunicationApi({ fetchImpl: () => waiting.promise });
  const saving = api.savePreferences({ "New messages": false });
  waiting.resolve(response(200, { data: { "New messages": false } }));
  assert.equal((await saving).ok, true);
  assert.equal(profileCache.peek(profileKey(id, true)), null);
  const late = deferred();
  const second = createCommunicationApi({ fetchImpl: () => late.promise }).savePreferences({ "New messages": true });
  setProfileAccount(other);
  profileCache.put(profileKey(other, true), { ok: true, current: true });
  late.resolve(response(200, { data: { "New messages": true } }));
  await second;
  assert.equal(profileCache.peek(profileKey(other, true)).current, true);
  setProfileAccount(null);
});

test("notification state discards a previous account's late reply", async () => {
  const waiting = deferred();
  const store = createNotificationStore({ notifications: () => waiting.promise });
  store.connect(id); const first = store.load(); store.connect(other);
  waiting.resolve(notificationResult); await first;
  assert.deepEqual(store.getSnapshot().items, []); assert.equal(store.getSnapshot().userId, other);
  store.connect(null); assert.equal(store.getSnapshot().unreadCount, null);
});

test("mark-as-read updates immediately and rolls back failed writes", async () => {
  const waiting = deferred();
  const store = createNotificationStore({ notifications: async () => notificationResult, readNotification: () => waiting.promise });
  store.connect(id); await store.load();
  const marked = store.markRead(alert.id);
  assert.equal(store.getSnapshot().unreadCount, 0); assert.ok(store.getSnapshot().items[0].readAt);
  waiting.resolve({ ok: false, status: 0 }); await marked;
  assert.equal(store.getSnapshot().unreadCount, 1); assert.equal(store.getSnapshot().items[0].readAt, null);
  assert.ok(store.getSnapshot().error);
});

test("a late count read cannot undo a newer read action; count requests are deduplicated", async () => {
  const oldCount = deferred(), write = deferred(); let counts = 0;
  const store = createNotificationStore({ notifications: async () => notificationResult, readNotification: () => write.promise,
    unreadCount: () => ++counts === 1 ? oldCount.promise : Promise.resolve({ ok: true, data: { unreadCount: 0 } }) });
  store.connect(id); await store.load();
  const old = store.count(); assert.equal(store.count(), old);
  const marked = store.markRead(id); write.resolve({ ok: true }); await marked;
  oldCount.resolve({ ok: true, data: { unreadCount: 1 } }); await old;
  assert.equal(store.getSnapshot().unreadCount, 0);
});

test("order adapters preserve frozen terms and do not invent funding, while messages merge by server sequence", () => {
  const order = mapRemoteOrder({ id, source: "SERVICE", status: "AWAITING_PAYMENT", clientId: other, studentId: id, agreedAmountEGP: 150,
    terms: { package: { name: "Fictional", description: "Saved", priceEGP: 100, includedFeatures: ["Design"] }, extras: [{ id: "extra", additionalPriceEGP: 50 }] } });
  assert.equal(order.status, "awaiting_payment"); assert.equal(order.serviceTerms.packagePriceEGP, 100);
  assert.equal(order.agreedAmountEGP, 150); assert.equal(order.initialPayment, undefined);
  const messages = mergeMessages([{ ...message, sequence: 2 }], [{ ...message, sequence: 2 }, { ...message, id: other, sequence: 1 }]);
  assert.deepEqual(messages.map(item => item.sequence), [1, 2]);
});

test("communication errors and supported notification titles have Arabic wording", () => {
  for (const status of [0, 401, 403, 409, 413, 415, 422, 503]) assert.ok(ar[communicationError({ status })]);
  for (const key of ["New order message", "New order", "Order updated", "Verification update", "Notification preferences", "Attachments (optional)"]) assert.ok(ar[key]);
});
