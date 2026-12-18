import { emailError, normalizeEmail, passwordError } from "./validation.js";
import { rateLimitFeedback } from "./rateLimitFeedback.js";

export async function requestPasswordRecovery(value) {
  const email = normalizeEmail(value);
  if (emailError(email) || email.length > 254)
    return { ok: false, errors: { email: "Enter a valid email address." } };
  return securityRequest("/auth/forgot-password", { email });
}

export async function resetSavedPassword(values) {
  const errors = {};
  const invalidPassword = passwordError(values?.password);
  if (invalidPassword) errors.password = invalidPassword;
  else if (values.password.length > 128)
    errors.password = "Use 8–128 characters, including a letter and a number.";
  if (
    typeof values?.confirmPassword !== "string" ||
    values.confirmPassword !== values?.password
  )
    errors.confirmPassword = "Passwords must match.";
  if (typeof values?.token !== "string" || !/^[a-f0-9]{64}$/.test(values.token))
    errors.form = "This reset link is invalid or expired. Request a new one.";
  if (Object.keys(errors).length) return { ok: false, errors };
  return securityRequest("/auth/reset-password", {
    token: values.token,
    password: values.password,
    confirmPassword: values.confirmPassword,
  });
}

export async function securityRequest(path, body) {
  try {
    const response = await fetch(`/api/v1${path}`, {
      method: body === undefined ? "GET" : "POST",
      credentials: "same-origin",
      cache: "no-store",
      headers: { "Content-Type": "application/json" },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      signal: AbortSignal.timeout(20000),
    });
    if (response.status === 429) return rateLimitFeedback(response);
    const result = await response.json();
    if (response.ok && result?.ok === true) return result;
    if (
      [400, 409, 503].includes(response.status) &&
      result?.errors &&
      typeof result.errors === "object"
    )
      return {
        ok: false,
        status: response.status,
        errors: Object.fromEntries(
          Object.entries(result.errors).filter(
            ([key, value]) =>
              [
                "email",
                "password",
                "confirmPassword",
                "currentPassword",
                "form",
                "headline",
                "about",
                "shortBio",
                "links",
                "skills",
                "languages",
                "location",
                "rateEGP",
                "organizationName",
                "fieldOfStudy",
                "yearLabel",
                "availability",
                "experience",
              ].includes(key) &&
              typeof value === "string" &&
              value.length <= 300,
          ),
        ),
      };
    return {
      ok: false,
      status: response.status,
      errors: {
        form:
          response.status === 404
            ? "This profile is private or unavailable."
            : response.status === 429
              ? "Too many attempts. Try again later."
              : "Unable to complete the request. Try again later.",
      },
    };
  } catch {
    return {
      ok: false,
      errors: {
        form:
          body === undefined
            ? "Could not load your profile. Check your connection and retry."
            : "We could not confirm the change. Check your connection before trying again.",
      },
    };
  }
}
