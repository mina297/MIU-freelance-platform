export function rateLimitFeedback(response, now = Date.now()) {
  const value = response.headers?.get?.("Retry-After");
  const seconds =
    typeof value === "string" && /^\d+$/.test(value.trim())
      ? Number(value)
      : Math.ceil((Date.parse(value) - now) / 1000);
  return {
    ok: false,
    code: "RATE_LIMITED",
    retryAfterSeconds:
      Number.isFinite(seconds) && seconds > 0
        ? Math.min(86400, Math.ceil(seconds))
        : 60,
    errors: { form: "Too many attempts. Try again later." },
  };
}
