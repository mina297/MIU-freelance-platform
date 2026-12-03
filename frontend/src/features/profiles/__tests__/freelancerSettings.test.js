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
} from "../freelancerSettingsModel.js";

const session = {
  status: "authenticated",
  user: {
    id: "student_001",
    role: "student",
    displayName: "Demo student",
    accountStatus: "active",
  },
};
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
