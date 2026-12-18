const LOGIN_FIELDS = new Set(["email", "password"]);

function validateLogin(values) {
  if (!values || typeof values !== "object" || Array.isArray(values)) {
    return { ok: false, errors: { form: "Send a login object." } };
  }
  const errors = {};
  if (Object.keys(values).some((field) => !LOGIN_FIELDS.has(field))) {
    errors.form = "Only email and password are allowed.";
  }
  const email = typeof values.email === "string" ? values.email.trim().toLowerCase() : "";
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/.test(email)) {
    errors.email = "Enter a valid email address.";
  }
  // Login checks the existing password, not the policy for creating a new one.
  if (typeof values.password !== "string" || !values.password || values.password.length > 128) {
    errors.password = "Enter your password (up to 128 characters).";
  }
  if (Object.keys(errors).length) return { ok: false, errors };
  return { ok: true, data: { email, password: values.password } };
}

module.exports = { validateLogin };
