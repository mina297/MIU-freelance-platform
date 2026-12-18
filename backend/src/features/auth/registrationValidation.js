const PUBLIC_ROLES = Object.freeze({ student: "STUDENT", client: "CLIENT" });
const REGISTRATION_FIELDS = new Set([
  "firstName", "lastName", "email", "password", "confirmPassword",
  "role", "country", "acceptTerms", "emailSubscription",
]);

// Pure validation: no database writes, hashing, sessions or logging of input.
function validateRegistration(values) {
  if (!values || typeof values !== "object" || Array.isArray(values)) {
    return { ok: false, errors: { form: "Send a registration object." } };
  }

  const errors = {};
  if (Object.keys(values).some((key) => !REGISTRATION_FIELDS.has(key))) {
    errors.form = "Only registration fields are allowed.";
  }
  for (const field of ["firstName", "lastName"]) {
    if (typeof values[field] !== "string" || !values[field].trim() ||
        values[field].trim().length > 100) {
      errors[field] = "Enter a name of up to 100 characters.";
    }
  }
  if (typeof values.role !== "string" || !Object.hasOwn(PUBLIC_ROLES, values.role)) {
    errors.role = "Choose Student or Client.";
  }
  const email = typeof values.email === "string"
    ? values.email.trim().toLowerCase() : "";
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/.test(email)) {
    errors.email = "Enter a valid email address.";
  } else if (values.role === "student" && !email.endsWith("@miuegypt.edu.eg")) {
    errors.email = "Use your university email ending in @miuegypt.edu.eg.";
  }
  if (typeof values.password !== "string" || values.password.length < 8 ||
      values.password.length > 128 || !/[a-z]/i.test(values.password) ||
      !/[0-9]/.test(values.password)) {
    errors.password = "Use 8–128 characters, including a letter and a number.";
  }
  if (typeof values.confirmPassword !== "string" ||
      !values.confirmPassword || values.confirmPassword !== values.password) {
    errors.confirmPassword = "Passwords must match.";
  }
  // Matches the current initial frontend list; staff country management is later work.
  if (values.country !== "Egypt") errors.country = "Choose an available country.";
  if (values.acceptTerms !== true) errors.acceptTerms = "Accept the terms to create an account.";
  if (values.emailSubscription !== undefined && typeof values.emailSubscription !== "boolean") {
    errors.emailSubscription = "Choose whether to subscribe to emails.";
  }
  if (Object.keys(errors).length) return { ok: false, errors };

  return {
    ok: true,
    // This private service input must never be sent back as an HTTP response.
    data: {
      firstName: values.firstName.trim(),
      lastName: values.lastName.trim(),
      email,
      password: values.password,
      role: PUBLIC_ROLES[values.role],
      country: values.country,
      acceptTerms: true,
      emailSubscription: values.emailSubscription ?? false,
    },
  };
}

module.exports = { validateRegistration };
