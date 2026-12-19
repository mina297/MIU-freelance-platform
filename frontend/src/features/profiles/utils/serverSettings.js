import { defaultSettings } from "../freelancerSettingsModel.js";
import {
  fetchOwnServerProfile,
  saveServerProfile,
} from "./remoteStudentProfile.js";
import { profileSessionGeneration } from "./profileCache.js";
let writeQueue = Promise.resolve();

export function settingsFromProfile(profile, email = "") {
  const defaults = defaultSettings();
  const stored = profile.data.settings ?? {};
  return {
    ...defaults,
    account: { ...defaults.account, ...stored.account, email },
    notifications: { ...defaults.notifications, ...stored.notifications },
    privacy: {
      ...defaults.privacy,
      ...stored.privacy,
      publicProfile: profile.isPublic,
    },
    preferences: {
      ...defaults.preferences,
      ...stored.preferences,
      ...profile.data.preferences,
    },
  };
}

export function settingsData(data, section, value) {
  const next = { ...data, settings: { ...data.settings, [section]: value } };
  if (section === "account") {
    next.settings.account = { ...value };
    delete next.settings.account.email;
  }
  if (section === "preferences")
    next.preferences = {
      language: value.language,
      appearance: value.appearance,
    };
  return next;
}

export function saveRemoteSettings(section, value, { patch = false } = {}) {
  if (!["account", "privacy", "preferences", "notifications"].includes(section))
    return Promise.reject(
      new Error("These profile settings are not available yet."),
    );
  const generation = profileSessionGeneration();
  const operation = writeQueue
    .catch(() => {})
    .then(async () => {
      if (generation !== profileSessionGeneration())
        throw new Error("Your session changed. Sign in again.");
      const current = await fetchOwnServerProfile();
      if (!current)
        throw new Error(
          "Could not load your profile. Check your connection and retry.",
        );
      if (patch) value = { ...settingsFromProfile(current)[section], ...value };
      const result = await saveServerProfile({
        ...current,
        isPublic:
          section === "privacy" ? value.publicProfile : current.isPublic,
        data: settingsData(current.data, section, value),
      });
      if (!result.ok)
        throw new Error(
          Object.values(result.errors ?? {}).join(" ") ||
            "Could not save profile changes. Try again later.",
        );
      return value;
    });
  writeQueue = operation;
  return operation;
}
