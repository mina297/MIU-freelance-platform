const express = require("express");
const { authJsonRequest } = require("./authJsonRequest");
const { validateLogin } = require("./loginValidation");
const { loginUser, lookupLoginUser, VERIFIED_VERSION } = require("./loginUser");
const { createVerifiedSession, revokeSession } = require("./sessions");
const { rateLimitResponse } = require("./authLimits");
const { sessionCookieName, sessionCookieOptions, readSessionCookie, enforceSessionTransport } = require("./sessionCookie");

function createLoginRouter({ getPrisma, secureCookies, allowedOrigins, authLimits }) {
  const router = express.Router();
  const name = sessionCookieName(secureCookies);
  const options = sessionCookieOptions(secureCookies);

  router.post("/login", ...authJsonRequest(allowedOrigins), enforceSessionTransport(secureCookies), async (req, res) => {
    const clearCookie = () => res.clearCookie(name, options);
    // Independent database round trips overlap instead of running back to back:
    // IP admission, the per-email reservation and the (read-only) user lookup.
    const ipAdmission = authLimits.admitLoginIP(req.ip);
    ipAdmission.catch(() => {});
    const validation = validateLogin(req.body);
    if (!validation.ok) {
      const ip = await ipAdmission;
      if (!ip.allowed) return rateLimitResponse(res, ip.retryAfterSeconds);
      clearCookie();
      return res.status(400).json(validation);
    }
    let reservation;
    let settled = false;
    try {
      const prisma = getPrisma();
      const oldToken = readSessionCookie(req, name);
      const lookup = lookupLoginUser(validation.data.email, prisma);
      lookup.catch(() => {});
      const reserving = authLimits.reserveLogin(validation.data.email, req.ip);
      reserving.catch(() => {});
      const [ip, reserved] = await Promise.allSettled([ipAdmission, reserving]);
      if (reserved.status === "fulfilled") reservation = reserved.value;
      if (ip.status === "rejected") throw ip.reason;
      if (reserved.status === "rejected") throw reserved.reason;
      if (!ip.value.allowed) {
        // The overlapped reservation is not used: release it without counting a failure.
        if (reservation.allowed) await authLimits.settleLogin(reservation, "cancel").catch(() => {});
        reservation = undefined;
        return rateLimitResponse(res, ip.value.retryAfterSeconds);
      }
      if (!reservation.allowed) {
        reservation = undefined;
        return rateLimitResponse(res, reserved.value.retryAfterSeconds);
      }
      const result = await loginUser(req.body, prisma, { lookup });
      if (!result.ok) {
        const activeLease = await authLimits.settleLogin(reservation, "failure");
        settled = true;
        if (!activeLease) throw new Error("Login admission expired.");
        if (oldToken) await revokeSession(oldToken, prisma);
        clearCookie();
        return res.status(401).json(result);
      }
      let session;
      if (oldToken) {
        const activeLease = await authLimits.settleLogin(reservation, "success");
        settled = true;
        if (!activeLease) throw new Error("Login admission expired.");
        // Session creation and replacement are committed together.
        session = await prisma.$transaction(async (tx) => {
          const created = await createVerifiedSession(result.user.id, tx, result[VERIFIED_VERSION]);
          if (!created) return null;
          await revokeSession(oldToken, tx);
          return created;
        });
      } else {
        // No cookie to replace: settle the reservation while the session is inserted.
        const [settling, creating] = await Promise.allSettled([
          authLimits.settleLogin(reservation, "success"),
          createVerifiedSession(result.user.id, prisma, result[VERIFIED_VERSION]),
        ]);
        settled = settling.status === "fulfilled";
        session = creating.status === "fulfilled" ? creating.value : null;
        const admitted = settling.status === "fulfilled" && settling.value;
        if (session && !admitted) {
          // Never keep a session whose admission was not confirmed.
          await revokeSession(session.token, prisma).catch(() => {});
          session = null;
        }
        if (settling.status === "rejected") throw settling.reason;
        if (!settling.value) throw new Error("Login admission expired.");
        if (creating.status === "rejected") throw creating.reason;
      }
      if (!session) {
        clearCookie();
        return res.status(401).json({ ok: false, code: "INVALID_CREDENTIALS",
          errors: { form: "Email or password is incorrect, or the account is unavailable." } });
      }
      res.cookie(name, session.token, { ...options, expires: session.expiresAt });
      return res.status(200).json(result);
    } catch (error) {
      clearCookie();
      if (reservation && !settled) await authLimits.settleLogin(reservation, "cancel").catch(() => {});
      throw error;
    }
  });
  return router;
}

module.exports = { createLoginRouter };
