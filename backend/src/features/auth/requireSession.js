const { getSessionUser } = require("./sessions");
const { readSessionCookie, sessionCookieName, sessionCookieOptions } = require("./sessionCookie");

function requireSession({ getPrisma, secureCookies }) {
  const name = sessionCookieName(secureCookies);
  const options = sessionCookieOptions(secureCookies);
  return async (req, res, next) => {
    res.set("Cache-Control", "no-store");
    const unauthenticated = () => {
      res.clearCookie(name, options);
      return res.status(401).json({ ok: false, code: "UNAUTHENTICATED",
        errors: { form: "Sign in to continue." } });
    };
    const token = readSessionCookie(req, name);
    if (!token) return unauthenticated();
    try {
      const user = await getSessionUser(token, getPrisma());
      if (!user) return unauthenticated();
      // This value comes only from the server-side cookie/session lookup.
      req.auth = { user };
      return next();
    } catch (error) {
      res.clearCookie(name, options);
      throw error;
    }
  };
}

module.exports = { requireSession };
