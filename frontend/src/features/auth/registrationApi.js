import { validateRegistration, normalizeEmail } from "./validation.js";
import { rateLimitFeedback } from "./rateLimitFeedback.js";

export const API_REGISTRATION_COUNTRIES = Object.freeze(["Egypt"]);
export const REGISTRATION_NOTICE =
  "Email registration saves your account on the server. Use test details only.";
const uncertain = () => ({
  ok: false,
  errors: {
    form: "We could not confirm registration. Check your connection before trying again.",
  },
});
const unavailable = () => ({
  ok: false,
  errors: {
    form: "Registration is unavailable. Please try again later.",
  },
});
const fields = [
  "firstName",
  "lastName",
  "email",
  "password",
  "confirmPassword",
  "role",
  "country",
  "acceptTerms",
  "emailSubscription",
];

export async function registerAccount(
  values,
  { fetchImpl = globalThis.fetch, timeoutMs = 20000 } = {},
) {
  const input =
    values && typeof values === "object" && !Array.isArray(values)
      ? values
      : {};
  const errors = validateRegistration(input, API_REGISTRATION_COUNTRIES);
  for (const field of ["firstName", "lastName"]) {
    if (typeof input[field] === "string" && input[field].trim().length > 100)
      errors[field] = "Enter a name of up to 100 characters.";
  }
  if (normalizeEmail(input.email).length > 254)
    errors.email = "Enter a valid email address.";
  if (typeof input.password === "string" && input.password.length > 128)
    errors.password = "Use 8–128 characters, including a letter and a number.";
  if (
    input.emailSubscription !== undefined &&
    typeof input.emailSubscription !== "boolean"
  )
    errors.emailSubscription = "Choose whether to subscribe to emails.";
  if (Object.keys(errors).length) return { ok: false, errors };

  const payload = Object.fromEntries(
    fields
      .filter((field) => input[field] !== undefined)
      .map((field) => [field, input[field]]),
  );
  payload.email = normalizeEmail(input.email);
  payload.firstName = input.firstName.trim();
  payload.lastName = input.lastName.trim();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchImpl("/api/v1/auth/register", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    if (response.status >= 500) return unavailable();
    if (response.status === 429) return rateLimitFeedback(response);
    const body = await response.json();
    if (response.status === 409 && body.code === "EMAIL_IN_USE") {
      return {
        ok: false,
        errors: { email: "This email address is already in use." },
      };
    }
    if (!response.ok) {
      const allowed = [...fields, "form"];
      const safeErrors = Object.fromEntries(
        Object.entries(body?.errors ?? {}).filter(
          ([field, message]) =>
            allowed.includes(field) &&
            typeof message === "string" &&
            message.length <= 300,
        ),
      );
      return Object.keys(safeErrors).length
        ? { ok: false, errors: safeErrors }
        : unavailable();
    }
    const user = body?.user;
    if (
      response.status !== 201 ||
      body.ok !== true ||
      !user ||
      typeof user.id !== "string" ||
      !user.id ||
      user.email !== payload.email ||
      user.role !== (payload.role === "student" ? "STUDENT" : "CLIENT") ||
      user.accountStatus !== "ACTIVE" ||
      user.verificationStatus !== "PENDING"
    )
      return uncertain();
    // Registration does not create a session. Return confirmation data only.
    return {
      ok: true,
      requiresSignIn: true,
      user: { id: user.id, email: user.email },
    };
  } catch {
    // A timeout/lost response does not prove that the server failed to save.
    return uncertain();
  } finally {
    clearTimeout(timer);
  }
}
