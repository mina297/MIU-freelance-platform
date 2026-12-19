const { AppError } = require("../../shared/errors");
const { UUID } = require("../../shared/authorization");
const NOTIFICATION_KEYS = [
  "New matching projects", "Project invitations", "Proposal status updates",
  "New messages", "Unread message reminders", "New orders", "Order updates",
  "Delivery reminders", "Cancellation requests", "New reviews",
  "Profile verification updates", "Platform announcements",
  "In-app notifications", "Email notifications",
];
const KINDS = { MESSAGE_RECEIVED: "New messages", MESSAGE_REMINDER: "Unread message reminders", ORDER_CREATED: "New orders", ORDER_UPDATED: "Order updates", VERIFICATION_UPDATED: "Profile verification updates" };
const deliveryCapabilities = () => ({ emailDeliveryAvailable: process.env.NOTIFICATION_EMAIL_ENABLED === "true" && !!process.env.RESEND_API_KEY && !!process.env.MAIL_FROM,
  remindersAvailable: process.env.NOTIFICATION_REMINDERS_ENABLED === "true" });
function notificationPreferences(profile) {
  const stored = profile?.data?.settings?.notifications;
  return Object.fromEntries(NOTIFICATION_KEYS.map(key => [key, typeof stored?.[key] === "boolean" ? stored[key] : true]));
}
function validateNotificationPreferences(value) {
  return !!value && typeof value === "object" && !Array.isArray(value) &&
    Object.entries(value).every(([key, item]) => NOTIFICATION_KEYS.includes(key) && typeof item === "boolean");
}
// Call only with server-derived event keys, recipient and order IDs, inside the
// domain transaction. No message text, evidence or external delivery is copied.
async function emitNotification(tx, { userId, kind, eventKey, orderId = null }) {
  if (!UUID.test(userId) || !Object.hasOwn(KINDS, kind) || typeof eventKey !== "string" || eventKey.length > 160 || !eventKey || (orderId !== null && !UUID.test(orderId)))
    throw new TypeError("Invalid internal notification event.");
  const recipient = await tx.user.findUnique({ where: { id: userId }, select: { accountStatus: true, profile: { select: { data: true } } } });
  const preferences = notificationPreferences(recipient?.profile);
  if (!recipient || recipient.accountStatus !== "ACTIVE" || !preferences[KINDS[kind]]) return null;
  if (deliveryCapabilities().emailDeliveryAvailable && preferences["Email notifications"]) await tx.notificationEmail.upsert({ where: { userId_eventKey: { userId, eventKey } },
    create: { userId, kind, eventKey, orderId }, update: {} });
  return preferences["In-app notifications"] ? tx.notification.upsert({ where: { userId_eventKey: { userId, eventKey } },
    create: { userId, kind, eventKey, orderId }, update: {}, select: { id: true } }) : null;
}
// Existing domains remain usable before this additive migration is deployed.
// Readiness is checked before entering their transaction (a missing-table error
// inside PostgreSQL would abort the transaction, even if caught in JavaScript).
const notificationEvents = {
  async prepare(prisma) {
    const [row] = await prisma.$queryRaw`SELECT to_regclass('public."Notification"') IS NOT NULL AS ready`;
    return row.ready ? emitNotification : async () => null;
  },
};
function notificationLink(item) { return item.orderId ? `/orders/${item.orderId}` : "/verify/pending"; }
function createNotificationsService({ prisma }) {
  return {
    async list(user, query = {}) {
      if (Object.keys(query).some(key => !["cursor", "unread"].includes(key)) || (query.cursor && !UUID.test(query.cursor)) || (query.unread !== undefined && query.unread !== "true"))
        throw new AppError(400, "VALIDATION_ERROR", "Choose a valid notification page.");
      let older = {};
      if (query.cursor) {
        const cursor = await prisma.notification.findFirst({ where: { id: query.cursor, userId: user.id }, select: { id: true, createdAt: true } });
        if (!cursor) throw new AppError(404, "NOT_FOUND", "Notification not found.");
        older = { OR: [{ createdAt: { lt: cursor.createdAt } }, { createdAt: cursor.createdAt, id: { lt: cursor.id } }] };
      }
      const rows = await prisma.notification.findMany({ where: { userId: user.id, ...(query.unread === "true" ? { readAt: null } : {}), ...older },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 26 });
      const items = rows.slice(0, 25);
      return { data: items.map(({ id, kind, createdAt, readAt, orderId }) => ({ id, kind, createdAt, readAt, href: notificationLink({ orderId }) })),
        nextCursor: rows.length > 25 ? items.at(-1).id : null, unreadCount: await prisma.notification.count({ where: { userId: user.id, readAt: null } }) };
    },
    async count(user) { return { unreadCount: await prisma.notification.count({ where: { userId: user.id, readAt: null } }) }; },
    async markRead(user, id) {
      if (!UUID.test(id)) throw new AppError(404, "NOT_FOUND", "Notification not found.");
      const item = await prisma.notification.findFirst({ where: { id, userId: user.id }, select: { id: true } });
      if (!item) throw new AppError(404, "NOT_FOUND", "Notification not found.");
      await prisma.notification.updateMany({ where: { id, userId: user.id, readAt: null }, data: { readAt: new Date() } });
      return { ok: true };
    },
    async preferences(user) {
      const profile = await prisma.profile.findUnique({ where: { userId: user.id }, select: { data: true } });
      return { data: notificationPreferences(profile), ...deliveryCapabilities() };
    },
    async savePreferences(user, patch) {
      if (!validateNotificationPreferences(patch) || !Object.keys(patch).length) throw new AppError(422, "VALIDATION_ERROR", "Send supported notification preferences.");
      return prisma.$transaction(async tx => {
        if ((await tx.user.updateMany({ where: { id: user.id, accountStatus: "ACTIVE" }, data: { updatedAt: new Date() } })).count !== 1)
          throw new AppError(403, "ACCOUNT_INACTIVE", "This account cannot change preferences.");
        const current = await tx.profile.findUnique({ where: { userId: user.id } });
        const notifications = { ...notificationPreferences(current), ...patch };
        const data = { ...current?.data, settings: { ...current?.data?.settings, notifications } };
        if (current) {
          const changed = await tx.profile.updateMany({ where: { userId: user.id, version: current.version }, data: { data, version: { increment: 1 } } });
          if (changed.count !== 1) throw new AppError(409, "CONFLICT", "Preferences changed. Reload and retry.");
        } else await tx.profile.create({ data: { userId: user.id, data, version: 1 } });
        return { data: notifications, ...deliveryCapabilities() };
      });
    },
  };
}
module.exports = { NOTIFICATION_KEYS, KINDS, deliveryCapabilities, validateNotificationPreferences, notificationPreferences, emitNotification, notificationEvents, createNotificationsService };
