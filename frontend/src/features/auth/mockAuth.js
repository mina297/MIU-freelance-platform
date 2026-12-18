import {
  isActiveUser,
  PUBLIC_REGISTRATION_ROLES,
  ROLES,
  toSessionUser,
} from "./session.js";

import {
  normalizeEmail,
  emailError,
  passwordError,
  validateRegistration,
} from "./validation.js";
export {
  normalizeEmail,
  emailError,
  passwordError,
  validateRegistration,
} from "./validation.js";
const initialCountries = Object.freeze(["Egypt"]);

// Fictional identities for the Phase 1 Google completion preview only.
export const GOOGLE_PREVIEW_PROFILES = Object.freeze({
  [ROLES.STUDENT]: Object.freeze({
    firstName: "Youssef",
    lastName: "Hassan",
    email: "google.student@miuegypt.edu.eg",
  }),
  [ROLES.CLIENT]: Object.freeze({
    firstName: "Mariam",
    lastName: "Nabil",
    email: "google.client@example.test",
  }),
});

/** One store per provider mount. Passwords stay in this private memory-only map. */
export function createMockAuthStore(fixtures = [], initialSettings) {
  const accounts = new Map(
    fixtures.map((user) => [
      user.id,
      {
        ...user,
        ...toSessionUser(user),
        email: normalizeEmail(user.email || `${user.id}@example.test`),
      },
    ]),
  );
  const passwords = new Map();
  let settings = initialSettings ?? { countries: initialCountries, audit: [] };
  let nextId = 1;
  const findByEmail = (email) =>
    [...accounts.values()].find((user) => user.email === normalizeEmail(email));
  function registerAccount(values, passwordRequired = true) {
    const errors = validateRegistration(values, settings.countries, {
      passwordRequired,
    });
    if (!errors.email && findByEmail(values.email))
      errors.email = "This email address is already in use.";
    if (Object.keys(errors).length) return { ok: false, errors };
    let id;
    do {
      id = `registered_${crypto.randomUUID()}_${nextId++}`;
    } while (accounts.has(id));
    const firstName = values.firstName.trim();
    const lastName = values.lastName.trim();
    const user = {
      id,
      firstName,
      lastName,
      displayName: `${firstName} ${lastName}`,
      country: values.country,
      emailSubscription: values.emailSubscription === true,
      acceptTerms: true,
      email: normalizeEmail(values.email),
      role: values.role,
      accountStatus: "active",
      verificationStatus: "pending",
    };
    accounts.set(id, user);
    if (passwordRequired) passwords.set(id, values.password);
    return { ok: true, user: toSessionUser(user) };
  }
  return {
    listUsers: () => [...accounts.values()].map((user) => ({ ...user })),
    getRegistrationSettings: () => settings,
    addRegistrationCountry(session, { country, reason }) {
      if (
        session.status !== "authenticated" ||
        !isActiveUser(session.user) ||
        session.user.role !== ROLES.SUPER_ADMIN
      ) {
        return {
          ok: false,
          message: "Only the Super Admin can add countries.",
        };
      }
      const name =
        typeof country === "string"
          ? country.trim().normalize("NFC").replace(/\s+/g, " ")
          : "";
      if (name.length > 80 || !/^\p{L}[\p{L}\p{M} .’'()-]*$/u.test(name)) {
        return { ok: false, message: "Enter a country name." };
      }
      if (
        settings.countries.some(
          (item) => item.toLowerCase() === name.toLowerCase(),
        )
      ) {
        return { ok: false, message: "This country is already available." };
      }
      if (typeof reason !== "string" || !reason.trim()) {
        return { ok: false, message: "A decision reason is required." };
      }
      settings = {
        countries: Object.freeze([...settings.countries, name]),
        audit: [
          {
            id: `registration-country-${name}`,
            timestamp: new Date().toISOString(),
            actor: session.user.displayName,
            action: "Add registration country",
            target: name,
            reason: reason.trim(),
            before: "Unavailable",
            after: "Available",
            result: "Simulated success",
          },
          ...settings.audit,
        ],
      };
      return { ok: true, message: "Country added to the sign-up list." };
    },
    findUser(id) {
      const user = accounts.get(id);
      return user ? toSessionUser(user) : undefined;
    },
    register: (values) => registerAccount(values),
    registerGoogle(values) {
      if (!PUBLIC_REGISTRATION_ROLES.includes(values.role))
        return { ok: false, errors: { role: "Choose Student or Client." } };
      const profile = GOOGLE_PREVIEW_PROFILES[values.role];
      const result = registerAccount({ ...values, ...profile }, false);
      if (result.errors?.email) {
        return {
          ok: false,
          errors: {
            form: "This preview account already exists. Use the demo reset form to set a password and sign in.",
          },
        };
      }
      return result;
    },
    login({ email, password }) {
      const errors = {};
      if (emailError(email)) errors.email = emailError(email);
      if (typeof password !== "string" || !password)
        errors.password = "Enter your password.";
      if (Object.keys(errors).length) return { ok: false, errors };
      const user = findByEmail(email);
      if (
        !user ||
        !passwords.has(user.id) ||
        passwords.get(user.id) !== password
      )
        return {
          ok: false,
          errors: { form: "Email or password is incorrect." },
        };
      if (!isActiveUser(user))
        return {
          ok: false,
          errors: {
            form: "This account is inactive.",
          },
        };
      return { ok: true, user: toSessionUser(user) };
    },
    forgotPassword(email) {
      if (emailError(email))
        return { ok: false, errors: { email: emailError(email) } };
      return {
        ok: true,
        message:
          "Prototype recovery: no email was sent. Use the reset form; no secure reset token is issued.",
      };
    },
    resetPassword({ email, password, confirmPassword }) {
      const errors = {};
      if (emailError(email)) errors.email = emailError(email);
      if (passwordError(password)) errors.password = passwordError(password);
      if (!confirmPassword || password !== confirmPassword)
        errors.confirmPassword = "Passwords must match.";
      if (Object.keys(errors).length) return { ok: false, errors };
      const user = findByEmail(email);
      if (!user)
        return {
          ok: false,
          errors: {
            email: "No account with this email exists in this prototype.",
          },
        };
      if (!isActiveUser(user))
        return {
          ok: false,
          errors: {
            form: "This account is inactive. Its password cannot be changed.",
          },
        };
      passwords.set(user.id, password);
      return {
        ok: true,
        message:
          "Prototype password updated until refresh. No secure token was checked.",
      };
    },
  };
}
