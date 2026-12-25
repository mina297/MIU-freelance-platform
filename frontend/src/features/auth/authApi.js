import { emailError, normalizeEmail } from "./validation.js";
import { rateLimitFeedback } from "./rateLimitFeedback.js";

export const LOGIN_NOTICE =
  "Sign in with your saved account. Your session uses a protected cookie.";
const roles = { STUDENT: "student", CLIENT: "client", ADMIN: "super_admin" };
// A committee account signs in as its committee. Only the Verification Committee has a
// workspace so far; the others open their labelled "planned feature" page.
const committeeRoles = {
  VERIFICATION: "verification_committee",
  MARKETPLACE_OPERATIONS: "marketplace_operations_committee",
  FINANCE: "finance_committee",
  SUPPORT_DISPUTES: "support_disputes_committee",
  AI_QUALITY: "ai_quality_committee",
};
const accountRole = (user) =>
  user.role === "COMMITTEE" && typeof user.committee === "string"
    ? Object.hasOwn(committeeRoles, user.committee) ? committeeRoles[user.committee] : undefined
    : Object.hasOwn(roles, user.role) ? roles[user.role] : undefined;
const verificationStates = [
  "PENDING",
  "APPROVED",
  "REJECTED",
  "RESUBMISSION_REQUESTED",
  "ESCALATED",
];
const fail = (message) => ({ ok: false, errors: { form: message } });

export function serverAccount(user) {
  if (
    !user ||
    typeof user !== "object" ||
    typeof user.id !== "string" ||
    !user.id.trim() ||
    typeof user.displayName !== "string" ||
    !user.displayName.trim() ||
    typeof user.role !== "string" ||
    accountRole(user) === undefined ||
    user.accountStatus !== "ACTIVE" ||
    !verificationStates.includes(user.verificationStatus) ||
    emailError(user.email) ||
    user.email.length > 254
  )
    return null;
  return {
    id: user.id,
    displayName: user.displayName,
    role: accountRole(user),
    accountStatus: "active",
    verificationStatus: user.verificationStatus.toLowerCase(),
    email: normalizeEmail(user.email),
    country: typeof user.country === "string" ? user.country : "",
  };
}

async function googleRequest(request, path, body) {
  if (typeof body.credential !== "string" || !body.credential)
    return fail("Google could not verify this sign-in. Try again.");
  const { status, data, response } = await request(path, { body });
  if (status === 429) return rateLimitFeedback(response);
  if (status === 200 && data?.ok === true && data.needsRegistration === true) {
    const text = (value) => (typeof value === "string" ? value : "");
    return {
      ok: true,
      needsRegistration: true,
      profile: {
        email: normalizeEmail(data.profile?.email),
        firstName: text(data.profile?.firstName),
        lastName: text(data.profile?.lastName),
      },
    };
  }
  if ([200, 201].includes(status) && data?.ok === true) {
    const user = serverAccount(data.user);
    return user
      ? { ok: true, user }
      : fail("Sign-in is unavailable. Please try again.");
  }
  const errors = data?.errors && typeof data.errors === "object" ? data.errors : {};
  const known = ["form", "role", "country", "acceptTerms", "emailSubscription"];
  const safe = Object.fromEntries(
    known.filter((key) => typeof errors[key] === "string").map((key) => [key, errors[key]]),
  );
  return {
    ok: false,
    ...(data?.code === "EMAIL_IN_USE" ? { code: "EMAIL_IN_USE" } : {}),
    errors: Object.keys(safe).length
      ? safe
      : { form: "Google sign-in is unavailable. Use the email form." },
  };
}

export function createAuthApi({ fetchImpl, timeoutMs = 20000 } = {}) {
  async function request(path, { body, signal } = {}) {
    const controller = new AbortController();
    const abort = () => controller.abort();
    signal?.addEventListener("abort", abort, { once: true });
    if (signal?.aborted) controller.abort();
    const timer = setTimeout(abort, timeoutMs);
    try {
      const response = await (fetchImpl ?? globalThis.fetch)(path, {
        method: body === undefined ? "GET" : "POST",
        credentials: "same-origin",
        cache: "no-store",
        headers:
          body === undefined
            ? { Accept: "application/json" }
            : { "Content-Type": "application/json" },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        signal: controller.signal,
      });
      if (response.status === 429) return { status: 429, data: null, response };
      const data = await response.json();
      return { status: response.status, data, response };
    } catch {
      return { status: 0, data: null };
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener("abort", abort);
    }
  }
  return {
    async login(values) {
      const errors = {};
      const email = normalizeEmail(values?.email);
      if (emailError(email) || email.length > 254)
        errors.email = "Enter a valid email address.";
      if (
        typeof values?.password !== "string" ||
        !values.password ||
        values.password.length > 128
      )
        errors.password = "Enter your password (up to 128 characters).";
      if (Object.keys(errors).length) return { ok: false, errors };
      const { status, data, response } = await request("/api/v1/auth/login", {
        body: { email, password: values.password },
      });
      if (status === 401)
        return fail(
          "Email or password is incorrect, or the account is unavailable.",
        );
      if (status === 429) return rateLimitFeedback(response);
      const user =
        status === 200 && data?.ok === true ? serverAccount(data.user) : null;
      return user
        ? { ok: true, user }
        : fail("Sign-in is unavailable. Please try again.");
    },
    async googleSignIn(credential) {
      return googleRequest(request, "/api/v1/auth/google", { credential });
    },
    async googleRegister(values) {
      return googleRequest(request, "/api/v1/auth/google/register", {
        credential: values?.credential,
        role: values?.role,
        country: values?.country,
        acceptTerms: values?.acceptTerms === true,
        emailSubscription: values?.emailSubscription === true,
      });
    },
    async currentUser({ signal } = {}) {
      const { status, data } = await request("/api/v1/users/me", { signal });
      if (status === 401) return { ok: false, unauthenticated: true };
      const user =
        status === 200 && data?.ok === true ? serverAccount(data.user) : null;
      return user
        ? { ok: true, user }
        : fail("We could not check your session. Try again.");
    },
    async logout() {
      const { status, data } = await request("/api/v1/auth/logout", {
        body: {},
      });
      return status === 200 && data?.ok === true
        ? { ok: true }
        : fail("We could not confirm sign-out. Please try again.");
    },
  };
}

export const authApi = createAuthApi();
