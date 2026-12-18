const emailPattern = /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/;
function objectFields(value, fields) {
  return !!value && typeof value === "object" && !Array.isArray(value) &&
    Object.keys(value).every(key => fields.includes(key));
}
function passwordErrors(value) {
  const errors = {};
  if (typeof value.password !== "string" || value.password.length < 8 || value.password.length > 128 ||
      !/[a-z]/i.test(value.password) || !/[0-9]/.test(value.password))
    errors.password = "Use 8–128 characters, including a letter and a number.";
  if (value.confirmPassword !== value.password || typeof value.confirmPassword !== "string")
    errors.confirmPassword = "Passwords must match.";
  return errors;
}
function validateSecurity(value, kind) {
  const fields = kind === "forgot" ? ["email"] : kind === "reset"
    ? ["token", "password", "confirmPassword"] : ["currentPassword", "password", "confirmPassword"];
  if (!objectFields(value, fields)) return { ok: false, errors: { form: "Only the required security fields are allowed." } };
  let data = { ...value };
  const errors = kind === "forgot" ? {} : passwordErrors(value);
  if (kind === "forgot") {
    data.email = typeof value.email === "string" ? value.email.trim().toLowerCase() : "";
    if (data.email.length > 254 || !emailPattern.test(data.email)) errors.email = "Enter a valid email address.";
  }
  if (kind === "reset" && (typeof value.token !== "string" || !/^[a-f0-9]{64}$/.test(value.token)))
    errors.form = "This reset link is invalid or expired. Request a new one.";
  if (kind === "change" && (typeof value.currentPassword !== "string" || !value.currentPassword || value.currentPassword.length > 128))
    errors.currentPassword = "Enter your current password.";
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, data };
}
module.exports = { validateSecurity, objectFields };
