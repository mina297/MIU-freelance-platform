function createLoginLimiter({ maxAttempts = 10, windowMs = 15 * 60 * 1000, now = Date.now } = {}) {
  const attempts = new Map();
  return (req, res, next) => {
    const time = now();
    const key = req.ip;
    let entry = attempts.get(key);
    if (!entry || entry.until <= time) {
      if (attempts.size >= 5000) {
        for (const [ip, record] of attempts) {
          if (record.until <= time) attempts.delete(ip);
        }
        if (attempts.size >= 5000 && !attempts.has(key)) {
          res.set("Retry-After", String(Math.ceil(windowMs / 1000)));
          return res.status(429).json({ ok: false, errors: { form: "Too many login attempts. Try again later." } });
        }
      }
      entry = { count: 0, until: time + windowMs };
      attempts.set(key, entry);
    }
    if (entry.count >= maxAttempts) {
      res.set("Retry-After", String(Math.max(1, Math.ceil((entry.until - time) / 1000))));
      return res.status(429).json({ ok: false, errors: { form: "Too many login attempts. Try again later." } });
    }
    entry.count++;
    next();
  };
}

module.exports = { createLoginLimiter };
