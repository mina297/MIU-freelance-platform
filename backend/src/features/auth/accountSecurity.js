const { randomBytes, createHash } = require("node:crypto");
const { hashPassword, verifyPassword } = require("./passwords");
const { writeAudit } = require("../../shared/audit");
const { RESET_TTL_MS, RESET_COOLDOWN_MS } = require("./recoveryPolicy");
const digest = token => createHash("sha256").update(token).digest("hex");
const PASSWORD_HISTORY_LIMIT = 5; // the current password plus the four before it
const REUSED_PASSWORD = { ok: false, errors: { password: "Choose a password you have not used among your last 5 passwords." } };
async function passwordReused(prisma, userId, currentHash, password) {
  if (await verifyPassword(password, currentHash)) return true;
  const previous = await prisma.passwordHistory.findMany({ where: { userId }, orderBy: { createdAt: "desc" },
    take: PASSWORD_HISTORY_LIMIT - 1, select: { passwordHash: true } });
  for (const entry of previous) if (await verifyPassword(password, entry.passwordHash)) return true; // sequential: scrypt is memory-heavy
  return false;
}
async function rememberPassword(tx, userId, oldHash) {
  await tx.passwordHistory.create({ data: { userId, passwordHash: oldHash } });
  const stale = await tx.passwordHistory.findMany({ where: { userId }, orderBy: { createdAt: "desc" },
    skip: PASSWORD_HISTORY_LIMIT - 1, select: { id: true } });
  if (stale.length) await tx.passwordHistory.deleteMany({ where: { id: { in: stale.map(entry => entry.id) } } });
}
const invalidReset = () => ({ ok: false, errors: { form: "This reset link is invalid or expired. Request a new one." } });

async function requestReset(email, prisma, mailer, { now = Date.now, onDeliveryError = () => {} } = {}) {
  if (!mailer) return { unavailable: true };
  // Response contents do not reveal registration or account status.
  const user = await prisma.user.findUnique({ where: { email }, select: { id: true, firstName: true, accountStatus: true, credentialVersion: true } });
  let deliver;
  if (user?.accountStatus === "ACTIVE") {
    const token = randomBytes(32).toString("hex");
    const tokenHash = digest(token);
    const issued = await prisma.$transaction(async tx => {
      const requestedAt = new Date(now());
      // Conditional account-row update serializes issuance and gives each account
      // a persistent cooldown shared across IPs/processes. Throttling stays generic.
      const claimed = await tx.user.updateMany({ where: { id: user.id, accountStatus: "ACTIVE",
        OR: [{ lastResetRequestedAt: null }, { lastResetRequestedAt: { lte: new Date(requestedAt.getTime() - RESET_COOLDOWN_MS) } }] },
        data: { lastResetRequestedAt: requestedAt } });
      if (claimed.count !== 1) return false;
      const current = await tx.user.findUnique({ where: { id: user.id }, select: { credentialVersion: true } });
      await tx.passwordReset.updateMany({ where: { userId: user.id, usedAt: null }, data: { usedAt: requestedAt } });
      await tx.passwordReset.create({ data: { userId: user.id, tokenHash,
        createdAt: requestedAt, credentialVersion: current.credentialVersion, expiresAt: new Date(requestedAt.getTime() + RESET_TTL_MS) } });
      await writeAudit(tx, { targetId: user.id, action: "PASSWORD_RESET_REQUESTED" });
      return true;
    });
    if (issued) deliver = async () => {
      try { await mailer.send({ email, token, firstName: user.firstName }); }
      catch {
        onDeliveryError();
        await prisma.passwordReset.updateMany({ where: { tokenHash, usedAt: null }, data: { usedAt: new Date() } });
      }
    };
  }
  return { ok: true, message: "If an active account matches this email, a reset link will be sent. Check your inbox and spam folder.", deliver };
}

async function resetPassword(values, prisma) {
  const tokenHash = digest(values.token);
  const reset = await prisma.passwordReset.findUnique({ where: { tokenHash }, include: { user: true } });
  if (!reset || reset.usedAt || reset.expiresAt <= new Date() || reset.user.accountStatus !== "ACTIVE" ||
      reset.credentialVersion !== reset.user.credentialVersion) return invalidReset();
  if (await passwordReused(prisma, reset.userId, reset.user.passwordHash, values.password)) return REUSED_PASSWORD;
  const passwordHash = await hashPassword(values.password);
  try {
    return await prisma.$transaction(async tx => {
      // CAS on the credential version serializes all password mutations for this account.
      const updated = await tx.user.updateMany({ where: { id: reset.userId, accountStatus: "ACTIVE",
        credentialVersion: reset.credentialVersion }, data: { passwordHash, credentialVersion: { increment: 1 } } });
      if (updated.count !== 1) return invalidReset();
      await rememberPassword(tx, reset.userId, reset.user.passwordHash);
      const consumed = await tx.passwordReset.updateMany({ where: { id: reset.id, usedAt: null,
        expiresAt: { gt: new Date() } }, data: { usedAt: new Date() } });
      if (consumed.count !== 1) throw new Error("RESET_CONFLICT");
      await tx.passwordReset.updateMany({ where: { userId: reset.userId, usedAt: null }, data: { usedAt: new Date() } });
      await tx.session.updateMany({ where: { userId: reset.userId, revokedAt: null }, data: { revokedAt: new Date() } });
      await writeAudit(tx, { actorId: reset.userId, targetId: reset.userId, action: "PASSWORD_RESET" });
      return { ok: true, message: "Password updated. Sign in with your new password." };
    });
  } catch (error) {
    if (error.message === "RESET_CONFLICT") return invalidReset();
    throw error;
  }
}

async function changePassword(userId, values, prisma) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user || user.accountStatus !== "ACTIVE" || !await verifyPassword(values.currentPassword, user.passwordHash))
    return { ok: false, errors: { currentPassword: "Current password is incorrect or the account is unavailable." } };
  if (await passwordReused(prisma, userId, user.passwordHash, values.password)) return REUSED_PASSWORD;
  const passwordHash = await hashPassword(values.password);
  return prisma.$transaction(async tx => {
    const changed = await tx.user.updateMany({ where: { id: userId, accountStatus: "ACTIVE",
      credentialVersion: user.credentialVersion }, data: { passwordHash, credentialVersion: { increment: 1 } } });
    if (changed.count !== 1) return { ok: false, errors: { form: "Account security changed. Sign in and try again." } };
    await rememberPassword(tx, userId, user.passwordHash);
    await tx.session.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });
    await tx.passwordReset.updateMany({ where: { userId, usedAt: null }, data: { usedAt: new Date() } });
    await writeAudit(tx, { actorId: userId, targetId: userId, action: "PASSWORD_CHANGED" });
    return { ok: true, message: "Password updated. Sign in with your new password." };
  });
}
module.exports = { requestReset, resetPassword, changePassword, RESET_TTL_MS, RESET_COOLDOWN_MS };
