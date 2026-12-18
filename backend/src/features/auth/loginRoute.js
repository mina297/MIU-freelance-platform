const express = require("express");
const { authJsonRequest } = require("./authJsonRequest");
const { validateLogin } = require("./loginValidation");
const { loginUser, VERIFIED_VERSION } = require("./loginUser");
const { createSession, revokeSession } = require("./sessions");
const { rateLimitResponse } = require("./authLimits");
const { sessionCookieName, sessionCookieOptions, readSessionCookie, enforceSessionTransport } = require("./sessionCookie");

function createLoginRouter({ getPrisma, secureCookies, allowedOrigins, authLimits }) {
  const router = express.Router();
  const name = sessionCookieName(secureCookies);
  const options = sessionCookieOptions(secureCookies);

  router.post("/login", ...authJsonRequest(allowedOrigins), enforceSessionTransport(secureCookies), authLimits.middleware("loginIP"), async (req, res) => {
    const clearCookie = () => res.clearCookie(name, options);
    const validation = validateLogin(req.body);
    if (!validation.ok) {
      clearCookie();
      return res.status(400).json(validation);
    }
    const reservation = await authLimits.reserveLogin(validation.data.email, req.ip);
    if (!reservation.allowed) return rateLimitResponse(res, reservation.retryAfterSeconds);
    let settled = false;
    try {
      const prisma = getPrisma();
      const oldToken = readSessionCookie(req, name);
      const result = await loginUser(req.body, prisma);
      const activeLease = await authLimits.settleLogin(reservation, result.ok ? "success" : "failure");
      settled = true;
      if (!activeLease) throw new Error("Login admission expired.");
      if (!result.ok) {
        if (oldToken) await revokeSession(oldToken, prisma);
        clearCookie();
        return res.status(401).json(result);
      }
      // Session creation and replacement are committed together.
      const session = await prisma.$transaction(async (tx) => {
        const created = await createSession(result.user.id, tx, result[VERIFIED_VERSION]);
        if (!created) return null;
        if (oldToken) await revokeSession(oldToken, tx);
        return created;
      });
      if (!session) {
        clearCookie();
        return res.status(401).json({ ok: false, code: "INVALID_CREDENTIALS",
          errors: { form: "Email or password is incorrect, or the account is unavailable." } });
      }
      res.cookie(name, session.token, { ...options, expires: session.expiresAt });
      return res.status(200).json(result);
    } catch (error) {
      clearCookie();
      if (!settled) await authLimits.settleLogin(reservation, "cancel");
      throw error;
    }
  });
  return router;
}

module.exports = { createLoginRouter };
