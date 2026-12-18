const { getSessionUser } = require("./sessions");
const { readSessionCookie, sessionCookieName } = require("./sessionCookie");

const SAFE = new Set(["GET", "HEAD", "OPTIONS"]);

// Identity for the marketplace, finance and committee modules: they expect
// req.user = { id, role, accountStatus, verificationStatus }. It comes only from the
// server-side session cookie, never from a header or body. No cookie or an invalid
// session leaves req.user unset, so protected routes answer 401.
function attachSessionUser({ getPrisma, secureCookies, allowedOrigins }) {
  const name = sessionCookieName(secureCookies);
  return async (req, res, next) => {
    try {
      // Account namespaces are served by the account routers, which authenticate themselves.
      if (/^\/(auth|users|profiles|files)(\/|$)/.test(req.path)) return next();
      const token = readSessionCookie(req, name);
      if (!token) return next();
      // Cookie-authenticated writes must come from an allowed origin (CSRF defence).
      if (!SAFE.has(req.method)) {
        const origin = req.get("Origin");
        if ((origin && !allowedOrigins.includes(origin)) || req.get("Sec-Fetch-Site") === "cross-site")
          return res.status(403).json({ error: { code: "FORBIDDEN_ORIGIN", message: "This request origin is not allowed.", details: [] } });
      }
      const user = await getSessionUser(token, getPrisma());
      if (user) req.user = { id: user.id, role: user.role, accountStatus: user.accountStatus, verificationStatus: user.verificationStatus };
      res.set("Cache-Control", "no-store");
      return next();
    } catch (error) {
      return next(error);
    }
  };
}

module.exports = { attachSessionUser };
