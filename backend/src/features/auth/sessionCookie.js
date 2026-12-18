function sessionCookieOptions(secure) {
  return { httpOnly: true, secure, sameSite: "lax", path: "/" };
}

function sessionCookieName(secure) {
  return secure ? "__Host-miu_session" : "miu_session";
}

function readSessionCookie(req, name) {
  const matches = (req.get("Cookie") || "").split(";")
    .map(part => part.trim()).filter(part => part.startsWith(`${name}=`));
  // Reject duplicate, encoded or malformed cookie values instead of guessing.
  if (matches.length !== 1) return null;
  const value = matches[0].slice(name.length + 1);
  return value.length === 64 && /^[a-f0-9]{64}$/.test(value) ? value : null;
}

function enforceSessionTransport(secureCookies) {
  return (req, res, next) => {
    if (secureCookies && !req.secure) {
      res.clearCookie(sessionCookieName(secureCookies), sessionCookieOptions(secureCookies));
      return res.status(403).json({ ok: false, errors: { form: "HTTPS is required for authentication." } });
    }
    next();
  };
}

module.exports = { sessionCookieOptions, sessionCookieName, readSessionCookie, enforceSessionTransport };
