import test from "node:test";
import assert from "node:assert/strict";
import {
  accountExport,
  defaultSettings,
  loadSettings,
  publicProfileVisibility,
  saveSettingsSection,
  SETTINGS_KEY,
  validateSettingsSection,
  validateAccountFieldGroup,
  accountIdentityKeys,
  accountContactKeys,
  saveAccountFields,
  saveAccountIdentity,
  getProfileCompletion,
} from "../freelancerSettingsModel.js";
import { PROFILE_EDIT_STORAGE_KEY } from "../constants.js";

const session = {
  status: "authenticated",
  user: {
    id: "student_001",
    role: "student",
    displayName: "Demo student",
    accountStatus: "active",
  },
};

test("account editors validate their own fields without hidden errors from other groups", () => {
  const account = {
    ...defaultSettings().account,
    email: "fixture@example.test",
    country: "Egypt",
  };
  assert.deepEqual(validateAccountFieldGroup(account, accountIdentityKeys), {});
  assert.ok(validateAccountFieldGroup(account, accountContactKeys).email);
  assert.ok(
    validateAccountFieldGroup({ ...account, country: "" }, accountIdentityKeys)
      .country,
  );
  assert.deepEqual(
    validateAccountFieldGroup(
      { ...account, email: "student@miuegypt.edu.eg", username: "!" },
      accountContactKeys,
    ),
    {},
  );
});

test("completion weights match saved fields and explain every missing contribution", () => {
  const empty = getProfileCompletion({}, { country: "Egypt" });
  assert.equal(empty.percentage, 0);
  assert.equal(
    empty.fields.reduce((total, field) => total + field.weight, 0),
    100,
  );
  const partial = getProfileCompletion(
    { displayName: "Demo Student" },
    { phone: "+201000000001" },
  );
  assert.equal(partial.percentage, 30);
  assert.equal(
    partial.fields.find((field) => field.target === "account-phone").complete,
    true,
  );
  assert.equal(
    partial.fields.find((field) => !field.complete).target,
    "profile-photo",
  );
  const complete = getProfileCompletion(
    {
      displayName: "Demo Student",
      profileImage: "photo.png",
      headline: "Designer",
      shortBio: "Demo",
      skills: ["React"],
      languages: ["Arabic"],
      availability: "Available",
      fieldOfStudy: "Computing",
      experience: "Demo",
      rateEGP: 100,
    },
    { phone: "+201000000001", country: "Egypt", city: "Cairo" },
  );
  assert.equal(complete.percentage, 100);
  assert.ok(complete.fields.every((field) => field.complete));
});

test("identity and contact saves preserve each other and roll back a failed public-profile write", () => {
  const memory = new Map();
  const storage = {
    getItem: (key) => memory.get(key) ?? null,
    setItem: (key, value) => memory.set(key, value),
    removeItem: (key) => memory.delete(key),
  };
  globalThis.window = { localStorage: storage };
  try {
    saveAccountFields(session, {
      email: "requested@miuegypt.edu.eg",
      phone: "+201000000000",
    });
    const identity = {
      username: "demo_student",
      country: "Egypt",
      city: "Cairo",
      dateOfBirth: "",
    };
    saveAccountIdentity(
      session,
      { displayName: "Demo Student", firstName: "Demo", profileImage: "" },
      identity,
    );
    const account = loadSettings(session.user.id).account;
    assert.equal(account.email, "requested@miuegypt.edu.eg");
    assert.equal(account.username, "demo_student");
    const profile = JSON.parse(memory.get(PROFILE_EDIT_STORAGE_KEY))[
      session.user.id
    ];
    assert.equal(profile.location, "Cairo, Egypt");
    assert.equal(profile.email, undefined);
    assert.equal(profile.dateOfBirth, undefined);
    saveAccountFields(session, { phone: "+201111111111" });
    assert.equal(
      loadSettings(session.user.id).account.username,
      "demo_student",
    );
    const beforeSettings = memory.get(SETTINGS_KEY);
    const beforeProfile = memory.get(PROFILE_EDIT_STORAGE_KEY);
    storage.setItem = (key, value) => {
      if (key === PROFILE_EDIT_STORAGE_KEY)
        throw new Error("Test quota failure");
      memory.set(key, value);
    };
    assert.throws(() =>
      saveAccountIdentity(
        session,
        { displayName: "Not saved" },
        { ...identity, username: "not_saved" },
      ),
    );
    assert.equal(memory.get(SETTINGS_KEY), beforeSettings);
    assert.equal(memory.get(PROFILE_EDIT_STORAGE_KEY), beforeProfile);
    assert.throws(() =>
      saveAccountIdentity(
        session,
        { displayName: "Invalid" },
        { ...identity, country: "" },
      ),
    );
    assert.equal(memory.get(SETTINGS_KEY), beforeSettings);
    assert.throws(() =>
      saveAccountFields({ ...session, status: "expired" }, { city: "Denied" }),
    );
  } finally {
    delete globalThis.window;
  }
});
test("settings isolate owners, merge sections and preserve stored values on invalid or blocked writes", () => {
  const memory = new Map();
  globalThis.window = {
    localStorage: {
      getItem: (key) => memory.get(key) ?? null,
      setItem: (key, value) => memory.set(key, value),
    },
  };
  try {
    const first = defaultSettings();
    saveSettingsSection(session, "privacy", {
      ...first.privacy,
      publicProfile: false,
    });
    saveSettingsSection(session, "notifications", {
      ...first.notifications,
      "New messages": false,
    });
    assert.equal(loadSettings(session.user.id).privacy.publicProfile, false);
    assert.equal(
      loadSettings(session.user.id).notifications["New messages"],
      false,
    );
    assert.equal(loadSettings("student_002").privacy.publicProfile, true);
    for (const denied of [
      { ...session, status: "expired" },
      { ...session, user: { ...session.user, accountStatus: "banned" } },
      { ...session, user: { ...session.user, role: "client" } },
    ])
      assert.throws(() =>
        saveSettingsSection(denied, "privacy", first.privacy),
      );
    const before = memory.get(SETTINGS_KEY);
    assert.throws(() =>
      saveSettingsSection(session, "payments", {
        methods: ["real-card"],
        preferred: "real-card",
        transactionNotifications: true,
      }),
    );
    assert.equal(memory.get(SETTINGS_KEY), before);
    window.localStorage.setItem = () => {
      throw new Error("Storage full");
    };
    assert.throws(() => saveSettingsSection(session, "privacy", first.privacy));
    assert.equal(memory.get(SETTINGS_KEY), before);
    memory.set(SETTINGS_KEY, "{broken");
    assert.throws(() => loadSettings(session.user.id));
    assert.equal(publicProfileVisibility(session.user.id).publicProfile, false);
    assert.throws(() => saveSettingsSection(session, "privacy", first.privacy));
  } finally {
    delete globalThis.window;
  }
});
test("settings validation rejects invalid contacts, dates, time zones, toggles and payout selections", () => {
  const defaults = defaultSettings();
  assert.deepEqual(validateSettingsSection("account", defaults.account), {});
  assert.ok(
    validateSettingsSection("account", {
      ...defaults.account,
      email: "someone@example.test",
    }).email,
  );
  assert.ok(
    validateSettingsSection("account", {
      ...defaults.account,
      dateOfBirth: "2025-02-31",
    }).dateOfBirth,
  );
  assert.ok(
    validateSettingsSection("account", {
      ...defaults.account,
      dateOfBirth: "2999-01-01",
    }).dateOfBirth,
  );
  assert.ok(
    validateSettingsSection("preferences", {
      ...defaults.preferences,
      timeZone: "Not/A_Zone",
    }).timeZone,
  );
  assert.ok(
    validateSettingsSection("privacy", {
      ...defaults.privacy,
      showRate: "false",
    }).showRate,
  );
  assert.ok(
    validateSettingsSection("payments", {
      ...defaults.payments,
      preferred: "sample-bank",
    }).preferred,
  );
  assert.ok(
    validateSettingsSection("payments", {
      ...defaults.payments,
      methods: ["sample-bank", "sample-bank"],
    }).methods,
  );
  assert.deepEqual(
    validateSettingsSection("payments", {
      ...defaults.payments,
      methods: ["sample-bank"],
      preferred: "sample-bank",
    }),
    {},
  );
});
test("export includes only the requested owner profile and settings", () => {
  const profile = { id: "student_001", displayName: "Demo student" };
  const exported = accountExport(session, profile, defaultSettings(), []);
  assert.equal(exported.profile.id, "student_001");
  assert.equal(exported.credentials, undefined);
  assert.throws(() =>
    accountExport(session, { id: "student_002" }, defaultSettings(), []),
  );
});
