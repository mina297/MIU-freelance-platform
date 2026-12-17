const { createHash, randomBytes } = require("node:crypto");
const { ACCOUNT_FIELDS, toAccountSummary } = require("./accountSummary");

const SESSION_TTL_MS = 8 * 60 * 60 * 1000;
const SESSION_IDLE_MS = 30 * 60 * 1000;

function tokenHash(token) {
  if (typeof token !== "string" || token.length !== 64 || !/^[a-f0-9]{64}$/.test(token)) {
    return null;
  }
  return createHash("sha256").update(token).digest("hex");
}

// Internal only: call after successful credential verification, never from a user ID request.
async function createSession(userId, prisma) {
  if (typeof userId !== "string" || !userId) return null;
  const user = await prisma.user.findUnique({
    where: { id: userId }, select: { id: true, accountStatus: true },
  });
  if (!user || user.accountStatus !== "ACTIVE") return null;

  const token = randomBytes(32).toString("hex");
  const now = new Date();
  const saved = await prisma.session.create({
    data: {
      userId: user.id,
      tokenHash: tokenHash(token),
      lastSeenAt: now,
      expiresAt: new Date(now.getTime() + SESSION_TTL_MS),
    },
    select: { expiresAt: true },
  });
  // This secret is for a future HttpOnly cookie, never a JSON response or log.
  return { token, expiresAt: saved.expiresAt };
}

async function getSessionUser(token, prisma) {
  const hash = tokenHash(token);
  if (!hash) return null;
  const session = await prisma.session.findUnique({
    where: { tokenHash: hash },
    select: {
      id: true, expiresAt: true, lastSeenAt: true, revokedAt: true,
      user: { select: ACCOUNT_FIELDS },
    },
  });
  const now = new Date();
  const idleCutoff = new Date(now.getTime() - SESSION_IDLE_MS);
  if (!session || session.revokedAt || session.expiresAt <= now ||
      session.lastSeenAt <= idleCutoff || session.user.accountStatus !== "ACTIVE") {
    return null;
  }

  // A concurrent revocation/expiry/suspension must not be undone by the activity update.
  const touched = await prisma.session.updateMany({
    where: {
      id: session.id, revokedAt: null, expiresAt: { gt: now },
      lastSeenAt: { gt: idleCutoff }, user: { is: { accountStatus: "ACTIVE" } },
    },
    data: { lastSeenAt: now },
  });
  return touched.count === 1 ? toAccountSummary(session.user) : null;
}

async function revokeSession(token, prisma) {
  const hash = tokenHash(token);
  if (!hash) return false;
  const result = await prisma.session.updateMany({
    where: { tokenHash: hash, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  return result.count > 0;
}

module.exports = { createSession, getSessionUser, revokeSession, SESSION_TTL_MS, SESSION_IDLE_MS };
