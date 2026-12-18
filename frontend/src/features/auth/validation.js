import { PUBLIC_REGISTRATION_ROLES, ROLES } from "./session.js";

export const normalizeEmail = (email) =>
  typeof email === "string" ? email.trim().toLowerCase() : "";
export const emailError = (email) =>
  /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/.test(normalizeEmail(email))
    ? ""
    : "Enter a valid email address.";
export const passwordError = (password) =>
  typeof password === "string" &&
  password.length >= 8 &&
  /[a-z]/i.test(password) &&
  /[0-9]/.test(password)
    ? ""
    : "Use at least 8 characters, including a letter and a number.";

const initialCountries = Object.freeze(["Egypt"]);

export function validateRegistration(
  values,
  countries = initialCountries,
  { passwordRequired = true } = {},
) {
  const errors = {};
  if (typeof values.firstName !== "string" || !values.firstName.trim())
    errors.firstName = "Enter your first name.";
  if (typeof values.lastName !== "string" || !values.lastName.trim())
    errors.lastName = "Enter your last name.";
  if (!countries.includes(values.country))
    errors.country = "Choose an available country.";
  if (values.acceptTerms !== true)
    errors.acceptTerms = "Accept the terms to create an account.";
  const email = normalizeEmail(values.email);
  const invalidEmail = emailError(email);
  if (invalidEmail) {
    errors.email = invalidEmail;
  } else if (
    values.role === ROLES.STUDENT &&
    !email.endsWith("@miuegypt.edu.eg")
  ) {
    errors.email = "Use your university email ending in @miuegypt.edu.eg.";
  }
  if (passwordRequired) {
    const invalidPassword = passwordError(values.password);
    if (invalidPassword) errors.password = invalidPassword;
    if (!values.confirmPassword || values.confirmPassword !== values.password)
      errors.confirmPassword = "Passwords must match.";
  }
  if (!PUBLIC_REGISTRATION_ROLES.includes(values.role))
    errors.role = "Choose Student or Client.";
  return errors;
}
