import test from "node:test";
import assert from "node:assert/strict";
import {
  settingsFromProfile,
  settingsData,
  saveRemoteSettings,
} from "../features/profiles/utils/serverSettings.js";

test("original settings controls map to private server data and authoritative publication", () => {
  const state = settingsFromProfile(
    {
      isPublic: false,
      data: {
        settings: {
          account: { phone: "+201000000001", city: "Cairo" },
          privacy: { showRate: false },
          preferences: { timeZone: "UTC", dateFormat: "YYYY-MM-DD" },
        },
        preferences: { language: "ar", appearance: "dark" },
      },
    },
    "owner@miuegypt.edu.eg",
  );
  assert.equal(state.account.phone, "+201000000001");
  assert.equal(state.account.email, "owner@miuegypt.edu.eg");
  assert.equal(state.privacy.publicProfile, false);
  assert.equal(state.privacy.showRate, false);
  assert.equal(state.preferences.timeZone, "UTC");
  assert.equal(state.preferences.language, "ar");
  assert.ok(
    state.notifications && state.payments && state.security && state.management,
  );
});

test("saving account controls cannot rewrite login email or overwrite professional fields", () => {
  const existing = {
    headline: "Designer",
    settings: { privacy: { showRate: false } },
  };
  const data = settingsData(existing, "account", {
    email: "ignored@example.test",
    phone: "+201000000001",
  });
  assert.equal(data.settings.account.email, undefined);
  assert.equal(data.headline, "Designer");
  assert.equal(data.settings.privacy.showRate, false);
  assert.equal(existing.settings.account, undefined);
});

test("remote preferences save through versioned profile writes with the original extra controls", async (t) => {
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, init) => {
    calls.push({ url, init });
    return {
      ok: true,
      json: async () =>
        init.method === "GET"
          ? {
              ok: true,
              profile: {
                version: 7,
                isPublic: false,
                data: { headline: "Keep" },
              },
            }
          : { ok: true },
    };
  });
  const preferences = {
    language: "ar",
    appearance: "dark",
    timeZone: "UTC",
    dateFormat: "YYYY-MM-DD",
    emailCommunication: true,
  };
  await saveRemoteSettings("preferences", preferences);
  const body = JSON.parse(calls[1].init.body);
  assert.equal(body.version, 7);
  assert.equal(body.data.headline, "Keep");
  assert.deepEqual(body.data.settings.preferences, preferences);
  assert.deepEqual(body.data.preferences, {
    language: "ar",
    appearance: "dark",
  });
  await assert.rejects(saveRemoteSettings("payments", {}), /not available/);
  assert.equal(calls.length, 2);
});
