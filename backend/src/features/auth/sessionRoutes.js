const express = require("express");
const { authJsonRequest, authOriginCheck } = require("./authJsonRequest");
const { requireSession } = require("./requireSession");
const { revokeSession } = require("./sessions");
const {
  readSessionCookie, sessionCookieName, sessionCookieOptions, enforceSessionTransport,
} = require("./sessionCookie");

function createSessionRouter({ getPrisma, secureCookies, allowedOrigins }) {
  const router = express.Router();
  const name = sessionCookieName(secureCookies);
  const options = sessionCookieOptions(secureCookies);
  const transport = enforceSessionTransport(secureCookies);

  router.get("/users/me", authOriginCheck(allowedOrigins), transport,
    requireSession({ getPrisma, secureCookies }), (req, res) => {
      res.status(200).json({ ok: true, user: req.auth.user });
    });

  router.post("/auth/logout", ...authJsonRequest(allowedOrigins), transport, async (req, res) => {
    // The session comes from the cookie, never an account ID or token in the body.
    if (req.body !== undefined && (!req.body || typeof req.body !== "object" ||
        Array.isArray(req.body) || Object.keys(req.body).length)) {
      return res.status(400).json({ ok: false,
        errors: { form: "Logout does not accept account or session fields." } });
    }
    try {
      const token = readSessionCookie(req, name);
      if (token) await revokeSession(token, getPrisma());
      res.clearCookie(name, options);
      // Repeated/expired/unknown sessions all get the same successful result.
      return res.status(200).json({ ok: true });
    } catch (error) {
      res.clearCookie(name, options);
      throw error;
    }
  });
  return router;
}

module.exports = { createSessionRouter };
