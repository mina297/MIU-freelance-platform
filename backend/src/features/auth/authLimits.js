const { createHmac, randomUUID } = require("node:crypto");
const WINDOW_MS = 15 * 60 * 1000;
const LEASE_MS = 60 * 1000;
const limits = Object.freeze({ registerIP: [5, WINDOW_MS], forgotIP: [5, WINDOW_MS],
  forgotIdentifier: [1, 60000], resetIP: [10, WINDOW_MS], changeIP: [5, WINDOW_MS], loginIP: [30, WINDOW_MS] });

function rateLimitResponse(res, seconds) {
  const retryAfterSeconds = Math.max(1, Math.ceil(seconds));
  res.set("Cache-Control", "no-store").set("Retry-After", String(retryAfterSeconds));
  return res.status(429).json({ ok: false, code: "RATE_LIMITED", retryAfterSeconds,
    errors: { form: "Too many attempts. Try again later." } });
}

function createAuthLimits({ store, secret, loginLimit = {} }) {
  function key(scope, parts) {
    if (typeof secret !== "string" || secret.length < 32) throw new Error("AUTH_RATE_LIMIT_SECRET must contain at least 32 characters.");
    return createHmac("sha256", secret).update(JSON.stringify([scope, ...parts])).digest("hex");
  }
  const prune = (events, now, windowMs) => events.filter(e => e.at > now - (e.kind === "pending" ? LEASE_MS : windowMs));
  const expires = (events, now, windowMs) => Math.max(now + 1000, ...events.map(e => e.at + (e.kind === "pending" ? LEASE_MS : windowMs)));
  const remaining = (events, now, windowMs) => Math.max(1, Math.ceil((Math.min(...events.map(e => e.at + (e.kind === "pending" ? LEASE_MS : windowMs))) - now) / 1000));
  async function take(scope, parts, max, windowMs, kind = "request") {
    const bucket = key(scope, parts);
    return store.transact(bucket, (stored, now) => {
      const events = prune(stored, now, windowMs);
      if (events.length >= max) return { events, expiresAt: expires(events, now, windowMs),
        result: { allowed: false, retryAfterSeconds: remaining(events, now, windowMs) } };
      const id = randomUUID();
      events.push({ id, at: now, kind });
      return { events, expiresAt: expires(events, now, windowMs), result: { allowed: true, id, key: bucket, admittedAt: now } };
    });
  }
  const loginIPLimit = () => [loginLimit.maxAttempts ?? limits.loginIP[0], loginLimit.windowMs ?? WINDOW_MS];
  return {
    // Same bucket as middleware("loginIP"), for handlers that overlap it with other work.
    admitLoginIP(ip) {
      const [max, windowMs] = loginIPLimit();
      return take("loginIP", [ip], max, windowMs);
    },
    middleware(scope) {
      const [max, windowMs] = scope === "loginIP"
        ? [loginLimit.maxAttempts ?? limits.loginIP[0], loginLimit.windowMs ?? WINDOW_MS] : limits[scope];
      return async (req, res, next) => {
        const parts = scope === "forgotIdentifier" ? [req.body.email.trim().toLowerCase()] : [req.ip];
        const result = await take(scope, parts, max, windowMs);
        if (!result.allowed) return rateLimitResponse(res, result.retryAfterSeconds);
        if (scope === "forgotIdentifier") req.recoveryAdmittedAt = result.admittedAt;
        next();
      };
    },
    reserveLogin(email, ip) { return take("loginFailures", [email, ip], 5, WINDOW_MS, "pending"); },
    async settleLogin(reservation, outcome) {
      return store.transact(reservation.key, (stored, now) => {
        let events = prune(stored, now, WINDOW_MS);
        const lease = events.find(e => e.id === reservation.id && e.kind === "pending");
        if (lease) {
          events = events.filter(e => e.id !== reservation.id && (outcome !== "success" || e.kind === "pending"));
          if (outcome === "failure") events.push({ id: reservation.id, at: now, kind: "failure" });
        }
        return { events, expiresAt: expires(events, now, WINDOW_MS), result: !!lease };
      });
    },
  };
}
module.exports = { createAuthLimits, rateLimitResponse, WINDOW_MS };
