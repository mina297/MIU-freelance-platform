const { createHash, randomBytes, randomUUID } = require("node:crypto");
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
async function createSession(userId, prisma, expectedVersion) {
  if (typeof userId !== "string" || !userId) return null;
  const user = await prisma.user.findUnique({
    where: { id: userId }, select: { id: true, accountStatus: true, credentialVersion: true },
  });
  if (!user || user.accountStatus !== "ACTIVE") return null;
  const credentialVersion = user.credentialVersion ?? 0;
  if (expectedVersion !== undefined && credentialVersion !== expectedVersion) return null;

  const token = randomBytes(32).toString("hex");
  const now = new Date();
  const saved = await prisma.session.create({
    data: {
      userId: user.id,
      credentialVersion,
      tokenHash: tokenHash(token),
      lastSeenAt: now,
      expiresAt: new Date(now.getTime() + SESSION_TTL_MS),
    },
    select: { expiresAt: true },
  });
  // This secret is for a future HttpOnly cookie, never a JSON response or log.
  return { token, expiresAt: saved.expiresAt };
}

// One statement: the account is re-checked (still ACTIVE, same credential version) and
// the session row inserted atomically, so credential changes or suspensions that land
// between verification and issuance cannot produce a session. Costs one round trip.
async function createVerifiedSession(userId, prisma, expectedVersion) {
  if (typeof userId !== "string" || !userId || !Number.isInteger(expectedVersion)) return null;
  const token = randomBytes(32).toString("hex");
  const now = Date.now();
  const expiresAt = new Date(now + SESSION_TTL_MS);
  const inserted = await prisma.$queryRaw`INSERT INTO "Session"
      ("id", "userId", "credentialVersion", "tokenHash", "lastSeenAt", "expiresAt")
    SELECT ${randomUUID()}::uuid, u."id", u."credentialVersion", ${tokenHash(token)},
      (to_timestamp(${now}::double precision / 1000.0) AT TIME ZONE 'UTC'),
      (to_timestamp(${expiresAt.getTime()}::double precision / 1000.0) AT TIME ZONE 'UTC')
    FROM "User" u
    WHERE u."id" = ${userId}::uuid AND u."accountStatus" = 'ACTIVE'
      AND u."credentialVersion" = ${expectedVersion}
    RETURNING "id"`;
  return inserted.length === 1 ? { token, expiresAt } : null;
}

async function getSessionUser(token, prisma) {
  const hash = tokenHash(token);
  if (!hash) return null;
  const session = await prisma.session.findUnique({
    where: { tokenHash: hash },
    select: {
      id: true, expiresAt: true, lastSeenAt: true, revokedAt: true,
      credentialVersion: true,
      user: { select: { ...ACCOUNT_FIELDS, credentialVersion: true } },
    },
  });
  const now = new Date();
  const idleCutoff = new Date(now.getTime() - SESSION_IDLE_MS);
  if (!session || session.revokedAt || session.expiresAt <= now ||
      session.lastSeenAt <= idleCutoff || session.user.accountStatus !== "ACTIVE" ||
      (session.credentialVersion ?? 0) !== (session.user.credentialVersion ?? 0)) {
    return null;
  }

  // A concurrent revocation/expiry/suspension must not be undone by the activity update.
  const touched = await prisma.session.updateMany({
    where: {
      id: session.id, revokedAt: null, expiresAt: { gt: now },
      lastSeenAt: { gt: idleCutoff },
      user: { is: { accountStatus: "ACTIVE", credentialVersion: session.credentialVersion ?? 0 } },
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

module.exports = { createSession, createVerifiedSession, getSessionUser, revokeSession, SESSION_TTL_MS, SESSION_IDLE_MS };
