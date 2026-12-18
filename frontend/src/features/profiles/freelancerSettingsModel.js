import { ownsProfile } from "./utils/profileOwnership.js";
import { readProfileLocalData } from "./utils/profileLocalStorage.js";
import { emailError } from "../auth/mockAuth.js";
import { saveProfileEdit } from "./utils/profileEditStorage.js";

export const SETTINGS_KEY = "miu.freelancer-settings.v1";
export const settingsTabs = [
  { id: "account", label: "Account Information" },
  { id: "professional", label: "Professional Profile" },
  { id: "security", label: "Login & Security" },
  { id: "notifications", label: "Notifications" },
  { id: "privacy", label: "Privacy & Visibility" },
  { id: "payments", label: "Payments & Payouts" },
  { id: "preferences", label: "Preferences" },
  { id: "management", label: "Account Management" },
];
export const notificationGroups = [
  [
    "Project notifications",
    ["New matching projects", "Project invitations", "Proposal status updates"],
  ],
  ["Messages", ["New messages", "Unread message reminders"]],
  [
    "Orders",
    [
      "New orders",
      "Order updates",
      "Delivery reminders",
      "Cancellation requests",
    ],
  ],
  [
    "Other notifications",
    ["New reviews", "Profile verification updates", "Platform announcements"],
  ],
  ["Notification channels", ["In-app notifications", "Email notifications"]],
];
export const notificationGroupIds = {
  "Project notifications": "notification-projects",
  Messages: "notification-messages",
  Orders: "notification-orders",
  "Other notifications": "notification-other",
  "Notification channels": "notification-channels",
};
// Only pages with multiple content headings get an expandable navigation item.
export const settingsSectionHeadings = {
  account: [
    { id: "account-completion", label: "Profile completion" },
    { id: "account-contact", label: "Contact and personal details" },
  ],
  professional: [{ id: "professional-portfolio", label: "Portfolio" }],
  security: [
    { id: "security-password", label: "Change password" },
    { id: "security-preferences", label: "Security preferences" },
    { id: "security-sessions", label: "Login activity and active sessions" },
  ],
  notifications: notificationGroups.map(([label]) => ({
    id: notificationGroupIds[label],
    label,
  })),
  privacy: [{ id: "profile-visibility", label: "Profile visibility" }],
  payments: [
    { id: "payment-methods", label: "Saved payment and payout methods" },
    { id: "payment-notifications", label: "Notifications" },
    { id: "payment-history", label: "Payout history" },
  ],
  preferences: [
    { id: "preferences-workspace", label: "Workspace preferences" },
    { id: "preferences-communication", label: "Communication preferences" },
  ],
  management: [
    { id: "management-data", label: "Download account data" },
    { id: "management-actions", label: "Account actions · simulation" },
  ],
};

// Demo completeness uses saved, non-sensitive fields only; weights total 100.
export function getProfileCompletion(profile, account) {
  const hasText = (value) => typeof value === "string" && Boolean(value.trim());
  const fields = [
    {
      label: "Phone number",
      action: "Add phone number",
      weight: 20,
      complete: hasText(account.phone),
      section: "account",
      target: "account-phone",
    },
    {
      label: "Profile photo",
      action: "Add profile photo",
      weight: 10,
      complete: hasText(profile.profileImage),
      section: "account",
      target: "profile-photo",
    },
    {
      label: "Display name",
      action: "Add your name",
      weight: 10,
      complete: hasText(profile.displayName),
      section: "account",
      target: "firstName",
    },
    {
      label: "Professional headline",
      action: "Add professional headline",
      weight: 10,
      complete: hasText(profile.headline),
      section: "professional",
      target: "headline",
    },
    {
      label: "Short bio",
      action: "Add short bio",
      weight: 10,
      complete: hasText(profile.shortBio),
      section: "professional",
      target: "shortBio",
    },
    {
      label: "Skills",
      action: "Add skills",
      weight: 10,
      complete: Boolean(profile.skills?.length),
      section: "professional",
      target: "skillsText",
    },
    {
      label: "Languages",
      action: "Add languages",
      weight: 5,
      complete: Boolean(profile.languages?.length),
      section: "professional",
      target: "languagesText",
    },
    {
      label: "Location",
      action: "Add your location",
      weight: 5,
      complete: hasText(account.country) && hasText(account.city),
      section: "account",
      target: "account-city",
    },
    {
      label: "Availability",
      action: "Add availability",
      weight: 5,
      complete: hasText(profile.availability),
      section: "professional",
      target: "availability",
    },
    {
      label: "Field of study",
      action: "Add field of study",
      weight: 5,
      complete: hasText(profile.fieldOfStudy),
      section: "professional",
      target: "fieldOfStudy",
    },
    {
      label: "Experience",
      action: "Add experience",
      weight: 5,
      complete: hasText(profile.experience),
      section: "professional",
      target: "experience",
    },
    {
      label: "Hourly rate (EGP)",
      action: "Add hourly rate",
      weight: 5,
      complete: Number(profile.rateEGP) > 0,
      section: "professional",
      target: "rateEGP",
    },
  ];
  return {
    fields,
    percentage: fields.reduce(
      (total, field) => total + (field.complete ? field.weight : 0),
      0,
    ),
  };
}
export const privacyLabels = {
  publicProfile: "Public profile",
  showRate: "Show hourly rate",
  showOnline: "Show online status",
  showLastActive: "Show last active",
  showContact: "Show contact information",
  clientMessages: "Allow client messages",
  searchEngines: "Search engine visibility",
};
export const notificationDescriptions = {
  "New matching projects":
    "When a new project matches the skills on your profile.",
  "Project invitations":
    "When a client invites you to submit a proposal for a project.",
  "Proposal status updates":
    "When a client shortlists, accepts or rejects your proposal.",
  "New messages": "When you receive a new message about your work.",
  "Unread message reminders": "Reminders for messages you have not read yet.",
  "New orders": "When a client places an order for one of your services.",
  "Order updates": "When an order changes status or a revision is requested.",
  "Delivery reminders":
    "Reminders when an order's delivery date is approaching.",
  "Cancellation requests": "When a client requests to cancel an order.",
  "New reviews": "When a client leaves a review after completed work.",
  "Profile verification updates":
    "When your verification is approved, rejected or needs more information.",
  "Platform announcements":
    "News about platform features, maintenance and university announcements.",
  "In-app notifications":
    "Show your selected notifications inside the platform.",
  "Email notifications":
    "Send your selected notifications to your account email address.",
};
export const sampleMethods = [
  { id: "sample-card", label: "Demo card ending 4242", kind: "card" },
  { id: "sample-bank", label: "Demo bank account ending 0000", kind: "bank" },
  {
    id: "sample-wallet",
    label: "Demo mobile wallet ending 0000",
    kind: "wallet",
  },
];
export function defaultSettings() {
  return {
    account: {
      username: "",
      email: "",
      phone: "",
      country: "Egypt",
      city: "",
      dateOfBirth: "",
    },
    notifications: Object.fromEntries(
      notificationGroups.flatMap(([, labels]) =>
        labels.map((label) => [label, true]),
      ),
    ),
    privacy: {
      publicProfile: true,
      showRate: true,
      showOnline: true,
      showLastActive: false,
      showContact: true,
      clientMessages: true,
      searchEngines: false,
    },
    payments: { methods: [], preferred: "", transactionNotifications: true },
    preferences: {
      language: "en",
      appearance: "light",
      timeZone: "Africa/Cairo",
      dateFormat: "DD/MM/YYYY",
      emailCommunication: true,
    },
    security: { twoFactor: false, securityNotifications: true },
    management: { request: "" },
  };
}
export function validateSettingsSection(section, value) {
  const errors = {};
  const sections = defaultSettings();
  const defaults = Object.hasOwn(sections, section) ? sections[section] : null;
  if (!defaults || !value || typeof value !== "object")
    return { form: "Invalid settings section." };
  for (const key of Object.keys(defaults)) {
    if (typeof defaults[key] === "boolean" && typeof value[key] !== "boolean")
      errors[key] = "Choose a valid option.";
    if (
      typeof defaults[key] === "string" &&
      (typeof value[key] !== "string" || value[key].length > 500)
    )
      errors[key] = "Use no more than 500 characters.";
  }
  if (Object.keys(errors).length) return errors;
  if (section === "account") {
    if (value.username && !/^[a-zA-Z0-9_]{3,30}$/.test(value.username))
      errors.username = "Use 3–30 letters, numbers or underscores.";
    if (
      value.email &&
      (emailError(value.email) ||
        !value.email.toLowerCase().endsWith("@miuegypt.edu.eg"))
    )
      errors.email = "Use your university email ending in @miuegypt.edu.eg.";
    if (value.phone && !/^\+?[\d ()-]{7,20}$/.test(value.phone))
      errors.phone = "Enter a valid phone number.";
    if (!value.country.trim()) errors.country = "Country is required.";
    if (value.dateOfBirth) {
      const date = new Date(`${value.dateOfBirth}T00:00:00Z`);
      if (
        !/^\d{4}-\d{2}-\d{2}$/.test(value.dateOfBirth) ||
        !Number.isFinite(date.getTime()) ||
        date.toISOString().slice(0, 10) !== value.dateOfBirth ||
        date > new Date() ||
        date.getUTCFullYear() < 1900
      )
        errors.dateOfBirth = "Choose a valid date of birth in the past.";
    }
  }
  if (section === "preferences") {
    if (!["en", "ar"].includes(value.language))
      errors.language = "Choose a valid language.";
    if (!["light", "dark", "system"].includes(value.appearance))
      errors.appearance = "Choose a valid appearance.";
    if (!["DD/MM/YYYY", "MM/DD/YYYY", "YYYY-MM-DD"].includes(value.dateFormat))
      errors.dateFormat = "Choose a valid date format.";
    try {
      new Intl.DateTimeFormat("en", { timeZone: value.timeZone }).format();
    } catch {
      errors.timeZone = "Choose a valid time zone.";
    }
  }
  if (section === "payments") {
    if (
      !Array.isArray(value.methods) ||
      new Set(value.methods).size !== value.methods.length ||
      value.methods.some(
        (id) => !sampleMethods.some((method) => method.id === id),
      )
    )
      errors.methods = "Choose a fictional payment method.";
    if (
      value.preferred &&
      (!Array.isArray(value.methods) ||
        !value.methods.includes(value.preferred))
    )
      errors.preferred = "Choose a saved payout method.";
  }
  if (
    section === "management" &&
    !["", "deactivate", "delete"].includes(value.request)
  )
    errors.request = "Choose a valid account action.";
  return errors;
}
function sanitize(section, value) {
  const errors = validateSettingsSection(section, value);
  if (Object.keys(errors).length)
    throw new Error(
      "Saved settings are invalid. Restore valid values before saving.",
    );
  return Object.fromEntries(
    Object.keys(defaultSettings()[section]).map((key) => [key, value[key]]),
  );
}
export function loadSettings(profileId) {
  const defaults = defaultSettings();
  if (typeof window === "undefined") return defaults;
  const record = readProfileLocalData(SETTINGS_KEY)[profileId];
  if (!record) return defaults;
  if (record.version !== 1)
    throw new Error("Saved settings version is unsupported.");
  return Object.fromEntries(
    Object.entries(defaults).map(([section, value]) => [
      section,
      sanitize(section, { ...value, ...record[section] }),
    ]),
  );
}
export function saveSettingsSection(session, section, value) {
  const id = session?.user?.id;
  if (!ownsProfile(session, id, "student"))
    throw new Error("Only the active student owner can save settings.");
  const next = sanitize(section, value);
  const all = readProfileLocalData(SETTINGS_KEY);
  all[id] = { ...all[id], version: 1, [section]: next };
  window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(all));
  return next;
}
export function validateAccountFieldGroup(value, keys) {
  const errors = validateSettingsSection("account", value);
  return Object.fromEntries(
    Object.entries(errors).filter(
      ([key]) => key === "form" || keys.includes(key),
    ),
  );
}
export const accountIdentityKeys = [
  "username",
  "country",
  "city",
  "dateOfBirth",
];
export const accountContactKeys = ["email", "phone"];
export function saveAccountFields(session, fields) {
  const current = loadSettings(session?.user?.id).account;
  const safeFields = Object.fromEntries(
    Object.keys(defaultSettings().account)
      .filter((key) => Object.hasOwn(fields, key))
      .map((key) => [key, fields[key]]),
  );
  return saveSettingsSection(session, "account", { ...current, ...safeFields });
}
export function saveAccountIdentity(session, profilePatch, identityFields) {
  const storage = window.localStorage;
  const current = loadSettings(session?.user?.id).account;
  const previousSettings = storage.getItem(SETTINGS_KEY);
  const fields = Object.fromEntries(
    accountIdentityKeys.map((key) => [key, identityFields[key]]),
  );
  const saved = saveAccountFields(session, fields);
  try {
    const locationChanged =
      saved.city !== current.city || saved.country !== current.country;
    saveProfileEdit(
      session.user.id,
      {
        ...profilePatch,
        ...(locationChanged
          ? {
              location: [saved.city.trim(), saved.country.trim()]
                .filter(Boolean)
                .join(", "),
            }
          : {}),
      },
      session,
    );
  } catch (error) {
    // The small private write must not survive a failed photo/profile write.
    try {
      if (previousSettings === null) storage.removeItem(SETTINGS_KEY);
      else storage.setItem(SETTINGS_KEY, previousSettings);
    } catch {
      throw new Error(
        "Could not finish saving all changes. Reload your saved details before retrying.",
      );
    }
    throw error;
  }
  return saved;
}
// Public presentation reads only privacy flags, never private account details.
export function publicProfileVisibility(profileId) {
  try {
    return loadSettings(profileId).privacy;
  } catch {
    return { ...defaultSettings().privacy, publicProfile: false };
  }
}
export function savedWorkspacePreferences(profileId) {
  try {
    const record = readProfileLocalData(SETTINGS_KEY)[profileId];
    return record?.preferences
      ? sanitize("preferences", {
          ...defaultSettings().preferences,
          ...record.preferences,
        })
      : null;
  } catch {
    return null;
  }
}
export function accountExport(session, profile, settings, portfolio) {
  if (!ownsProfile(session, profile?.id, "student"))
    throw new Error("Only the profile owner can export data.");
  return {
    version: 1,
    disclosure:
      "Local frontend preview export; excludes passwords, credential hashes and other accounts.",
    profile,
    settings,
    portfolio,
  };
}
