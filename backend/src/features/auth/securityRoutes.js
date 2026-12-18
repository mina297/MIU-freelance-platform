const express = require("express");
const { authJsonRequest, authOriginCheck } = require("./authJsonRequest");
const { enforceSessionTransport, sessionCookieName, sessionCookieOptions } = require("./sessionCookie");
const { requireSession } = require("./requireSession");
const { validateSecurity, objectFields } = require("./securityValidation");
const { requestReset, resetPassword, changePassword } = require("./accountSecurity");
const { createRecoveryMailer } = require("./recoveryMailer");
const { writeAudit } = require("../../shared/audit");
const { reportRecoveryEvent } = require("./recoveryEvents");

function createSecurityRouter({ getPrisma, secureCookies, allowedOrigins, mailer = createRecoveryMailer(), recoveryEvent = reportRecoveryEvent, authLimits }) {
  const router = express.Router();
  const transport = enforceSessionTransport(secureCookies);
  const authenticated = requireSession({ getPrisma, secureCookies });
  const guard = [...authJsonRequest(allowedOrigins), transport];
  const clear = res => res.clearCookie(sessionCookieName(secureCookies), sessionCookieOptions(secureCookies));
  router.post("/auth/forgot-password", ...guard, authLimits.middleware("forgotIP"), async (req, res, next) => {
    const validation = validateSecurity(req.body, "forgot");
    if (!validation.ok) return res.status(400).json(validation);
    if (!mailer) return res.status(503).json({ ok: false, errors: { form: "Password recovery email is not configured yet. Please contact support." } });
    return authLimits.middleware("forgotIdentifier")(req, res, next);
  }, (req, res) => {
    // Both lookup and delivery happen after the generic response, so neither
    // database nor provider latency reveals which addresses exist. This initial
    // in-process dispatcher is not a durable mail queue; retries need a new request.
    res.once("finish", () => {
      void Promise.resolve().then(() => requestReset(req.body.email.trim().toLowerCase(), getPrisma(), mailer, {
        now: () => req.recoveryAdmittedAt,
        onDeliveryError: () => recoveryEvent("RECOVERY_DELIVERY_FAILED"),
      })).then(result => result.deliver?.()).catch(() => recoveryEvent("RECOVERY_DISPATCH_FAILED"));
    });
    return res.status(200).json({ ok: true,
      message: "If an active account matches this email, a reset link will be sent. Check your inbox and spam folder." });
  });
  router.post("/auth/reset-password", ...guard, authLimits.middleware("resetIP"), async (req, res) => {
    const validation = validateSecurity(req.body, "reset");
    if (!validation.ok) return res.status(400).json(validation);
    const result = await resetPassword(validation.data, getPrisma());
    if (result.ok) clear(res);
    return res.status(result.ok ? 200 : 400).json(result);
  });
  router.post("/users/me/password", ...guard, authLimits.middleware("changeIP"), authenticated, async (req, res) => {
    const validation = validateSecurity(req.body, "change");
    if (!validation.ok) return res.status(400).json(validation);
    const result = await changePassword(req.auth.user.id, validation.data, getPrisma());
    if (result.ok) clear(res);
    return res.status(result.ok ? 200 : 400).json(result);
  });
  router.get("/users/me/sessions", authOriginCheck(allowedOrigins), transport, authenticated, async (req, res) => {
    const prisma = getPrisma();
    const owner = await prisma.user.findUnique({ where: { id: req.auth.user.id }, select: { credentialVersion: true } });
    const sessions = await prisma.session.findMany({ where: { userId: req.auth.user.id, credentialVersion: owner.credentialVersion, revokedAt: null,
      expiresAt: { gt: new Date() }, lastSeenAt: { gt: new Date(Date.now() - 30 * 60 * 1000) } },
      select: { id: true, createdAt: true, lastSeenAt: true, expiresAt: true }, take: 100,
      orderBy: { createdAt: "desc" } });
    res.json({ ok: true, sessions });
  });
  router.post("/users/me/sessions/revoke", ...guard, authenticated, async (req, res) => {
    if (!objectFields(req.body, []) || !req.body)
      return res.status(400).json({ ok: false, errors: { form: "Send an empty object." } });
    const userId = req.auth.user.id;
    await getPrisma().$transaction(async tx => {
      // Version invalidates sessions created concurrently using an older verified password.
      await tx.user.update({ where: { id: userId }, data: { credentialVersion: { increment: 1 } } });
      await tx.session.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });
      await tx.passwordReset.updateMany({ where: { userId, usedAt: null }, data: { usedAt: new Date() } });
      await writeAudit(tx, { actorId: userId, targetId: userId, action: "SESSIONS_REVOKED" });
    });
    clear(res);
    return res.json({ ok: true, message: "All sessions signed out. Sign in again." });
  });
  return router;
}
module.exports = { createSecurityRouter };
