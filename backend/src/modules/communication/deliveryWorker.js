const {
  notificationPreferences,
  KINDS,
  emitNotification,
} = require("./notifications");
const { createAuditWriter } = require("../audit/audit.service");
const { UUID } = require("../../shared/authorization");
const TITLES = {
  MESSAGE_RECEIVED: "New order message / رسالة جديدة",
  MESSAGE_REMINDER: "Unread order messages / رسائل غير مقروءة",
  ORDER_CREATED: "New order / طلب جديد",
  ORDER_UPDATED: "Order updated / تحديث الطلب",
  VERIFICATION_UPDATED: "Verification update / تحديث التحقق",
};
function createNotificationMailer({
  env = process.env,
  fetchImpl = fetch,
} = {}) {
  let origin;
  try {
    const url = new URL(env.APP_ORIGIN);
    if (
      url.username ||
      url.password ||
      url.pathname !== "/" ||
      url.search ||
      url.hash ||
      (url.protocol !== "https:" &&
        !(
          env.NODE_ENV !== "production" &&
          url.protocol === "http:" &&
          ["localhost", "127.0.0.1"].includes(url.hostname)
        ))
    )
      return null;
    origin = url.origin;
  } catch {
    return null;
  }
  if (!env.RESEND_API_KEY || !env.MAIL_FROM || /[\r\n]/.test(env.MAIL_FROM))
    return null;
  return {
    payload(job, email) {
      return {
        from: env.MAIL_FROM,
        to: [email],
        subject: TITLES[job.kind] ?? "MIU Freelance update",
        text: `MIU Freelance\n${TITLES[job.kind] ?? "Update"}\n\nSign in to view this update / سجّل الدخول لعرض التحديث:\n${origin}${job.orderId ? `/orders/${job.orderId}` : "/verify/pending"}\n\nManage email preferences / تفضيلات الإشعارات: ${origin}/notifications`,
      };
    },
    async send(job) {
      const response = await fetchImpl("https://api.resend.com/emails", {
        method: "POST",
        redirect: "error",
        signal: AbortSignal.timeout(10000),
        headers: {
          Authorization: `Bearer ${env.RESEND_API_KEY}`,
          "Content-Type": "application/json",
          "Idempotency-Key": `miu-notification/${job.id}`,
        },
        body: JSON.stringify(job.payload),
      });
      if (!response.ok) throw new Error("NOTIFICATION_DELIVERY_FAILED");
      const result = await response.json();
      if (typeof result.id !== "string")
        throw new Error("NOTIFICATION_DELIVERY_FAILED");
      return result.id;
    },
  };
}
function createDeliveryWorker({
  prisma,
  mailer = createNotificationMailer(),
  now = () => new Date(),
  emailEnabled = () => process.env.NOTIFICATION_EMAIL_ENABLED === "true",
  remindersEnabled = () =>
    process.env.NOTIFICATION_REMINDERS_ENABLED === "true",
  audit = createAuditWriter(),
  userId = null,
}) {
  if (userId !== null && !UUID.test(userId))
    throw new TypeError("Invalid worker account scope.");
  let running = false;
  async function expireEvidence() {
    const ids = await prisma.verificationCase.findMany({
      where: {
        ...(userId ? { userId } : {}),
        status: { in: ["APPROVED", "REJECTED", "RESUBMISSION_REQUESTED"] },
        evidenceDeleteAfter: { lte: now() },
        evidenceDeletedAt: null,
      },
      take: 50,
      select: { id: true },
    });
    for (const item of ids)
      await prisma.$transaction(async (tx) => {
        const changed = await tx.verificationCase.updateMany({
          where: {
            id: item.id,
            status: { in: ["APPROVED", "REJECTED", "RESUBMISSION_REQUESTED"] },
            evidenceDeleteAfter: { lte: now() },
            evidenceDeletedAt: null,
          },
          data: {
            evidence: { simulated: true, redacted: true },
            evidenceDeletedAt: now(),
          },
        });
        if (changed.count)
          await audit.record(tx, {
            actorId: null,
            action: "verification.evidence_deleted",
            targetType: "VerificationCase",
            targetId: item.id,
            reason: "30-day final-decision retention policy",
          });
      });
  }
  async function reminders() {
    if (!remindersEnabled()) return;
    const before = new Date(now().getTime() - 86400000);
    // One reminder per order/recipient/UTC day, only for messages not acknowledged
    // by that recipient. A terminal order never generates a new reminder.
    const rows =
      await prisma.$queryRaw`SELECT DISTINCT o."id" AS "orderId", p."userId"
      FROM "Order" o CROSS JOIN LATERAL (VALUES(o."clientId"),(o."studentId")) AS p("userId")
      JOIN "User" u ON u.id=p."userId" AND u."accountStatus"='ACTIVE'
      LEFT JOIN "OrderMessageRead" r ON r."orderId"=o.id AND r."userId"=p."userId"
      WHERE (${userId}::uuid IS NULL OR p."userId"=${userId}::uuid) AND o.status NOT IN ('COMPLETED','CANCELLED') AND EXISTS (SELECT 1 FROM "OrderMessage" m
        WHERE m."orderId"=o.id AND m."senderId"<>p."userId" AND m.sequence>COALESCE(r."lastReadSequence",0) AND m."createdAt"<=${before}) LIMIT 50`;
    for (const row of rows)
      await prisma.$transaction((tx) =>
        emitNotification(tx, {
          ...row,
          kind: "MESSAGE_REMINDER",
          eventKey: `reminder:${row.orderId}:${row.userId}:${now().toISOString().slice(0, 10)}`,
        }),
      );
  }
  async function dispatch() {
    if (!emailEnabled() || !mailer) return;
    for (let count = 0; count < 20; count++) {
      const time = now(),
        lease = new Date(time.getTime() + 60000);
      const rows =
        await prisma.$queryRaw`UPDATE "NotificationEmail" SET status='SENDING', "leaseUntil"=${lease}, attempts=attempts+1,
        "firstAttemptAt"=COALESCE("firstAttemptAt",${time}) WHERE id=(SELECT id FROM "NotificationEmail"
        WHERE (${userId}::uuid IS NULL OR "userId"=${userId}::uuid) AND ((status='PENDING' AND "nextAttemptAt"<=${time}) OR (status='SENDING' AND "leaseUntil"<${time}))
        ORDER BY "nextAttemptAt",id FOR UPDATE SKIP LOCKED LIMIT 1) RETURNING *`;
      const job = rows[0];
      if (!job) return;
      const guard = { id: job.id, status: "SENDING", leaseUntil: lease };
      const user = await prisma.user.findUnique({
        where: { id: job.userId },
        select: {
          accountStatus: true,
          email: true,
          profile: { select: { data: true } },
        },
      });
      const prefs = notificationPreferences(user?.profile);
      const old = time.getTime() - job.firstAttemptAt.getTime() >= 23 * 3600000;
      if (
        !user ||
        user.accountStatus !== "ACTIVE" ||
        !prefs["Email notifications"] ||
        !prefs[KINDS[job.kind]] ||
        (job.payload && job.payload.to[0] !== user.email) ||
        old
      ) {
        await prisma.notificationEmail.updateMany({
          where: guard,
          data: { status: old ? "FAILED" : "CANCELLED", leaseUntil: null },
        });
        continue;
      }
      if (!job.payload) {
        job.payload = mailer.payload(job, user.email);
        await prisma.notificationEmail.updateMany({
          where: guard,
          data: { payload: job.payload },
        });
      }
      try {
        const providerId = await mailer.send(job);
        await prisma.notificationEmail.updateMany({
          where: guard,
          data: { status: "SENT", sentAt: now(), providerId, leaseUntil: null },
        });
      } catch {
        await prisma.notificationEmail.updateMany({
          where: guard,
          data: {
            status: job.attempts >= 8 ? "FAILED" : "PENDING",
            leaseUntil: null,
            nextAttemptAt: new Date(
              time.getTime() +
                Math.min(3600, 60 * 2 ** (job.attempts - 1)) * 1000,
            ),
          },
        });
      }
    }
  }
  return {
    async tick() {
      if (running) return;
      running = true;
      try {
        await expireEvidence();
        await reminders();
        await dispatch();
      } finally {
        running = false;
      }
    },
    expireEvidence,
    reminders,
    dispatch,
  };
}
module.exports = { createDeliveryWorker, createNotificationMailer };
