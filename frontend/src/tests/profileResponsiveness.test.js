import test from "node:test";
import { setImmediate } from "node:timers";
import assert from "node:assert/strict";
import {
  createResourceCache,
  profileCache,
  profileKey,
  setProfileAccount,
} from "../features/profiles/utils/profileCache.js";
import { createOptimisticActions } from "../features/profiles/utils/optimisticActions.js";
import {
  fetchProfileResult,
  getCachedProfile,
  fetchOwnServerProfile,
  saveServerProfile,
} from "../features/profiles/utils/remoteStudentProfile.js";
import { saveRemoteSettings } from "../features/profiles/utils/serverSettings.js";
import {
  syncProfileSession,
  preloadProfileHref,
} from "../features/profiles/utils/profilePreload.js";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { createServer } from "vite";

const id = "11111111-1111-4111-8111-111111111111";
const other = "22222222-2222-4222-8222-222222222222";
const profile = (extra = {}) => ({
  id,
  role: "STUDENT",
  displayName: "Test Student",
  version: 0,
  isPublic: false,
  data: {},
  ...extra,
});
function deferred() {
  let resolve, reject;
  const promise = new Promise((a, b) => {
    resolve = a;
    reject = b;
  });
  return { promise, resolve, reject };
}
const tick = () => new Promise((resolve) => setImmediate(resolve));

test("prefetched data is synchronous, reads deduplicate, and expired data stays available during revalidation", async () => {
  let time = 0,
    calls = 0;
  const cache = createResourceCache({ now: () => time });
  const first = deferred();
  const loader = () => {
    calls++;
    return first.promise;
  };
  const a = cache.read("one", loader, { ttl: 10 });
  const b = cache.read("one", loader);
  await tick();
  assert.equal(calls, 1);
  first.resolve({ ok: true, value: "old" });
  await Promise.all([a, b]);
  assert.equal(cache.peek("one").value, "old");
  await cache.read("one", loader);
  assert.equal(calls, 1);
  time = 11;
  const next = deferred();
  const refresh = cache.read("one", () => next.promise);
  assert.equal(cache.peek("one").value, "old");
  next.resolve({ ok: false, status: 503 });
  await refresh;
  assert.equal(cache.peek("one").value, "old");
  await cache.read("one", async () => ({ ok: false, status: 404 }), {
    force: true,
  });
  assert.equal(cache.peek("one"), null);
});

test("late requests cannot undo a committed save or restore a cleared session cache", async () => {
  const cache = createResourceCache();
  const slow = deferred();
  const read = cache.read("owner", () => slow.promise);
  await tick();
  cache.put("owner", { ok: true, value: "new save" });
  slow.resolve({ ok: true, value: "obsolete" });
  assert.equal((await read).value, "new save");
  const stale = deferred();
  const previousSession = cache.read("other", () => stale.promise);
  await tick();
  cache.clear();
  stale.resolve({ ok: true, value: "private" });
  assert.equal((await previousSession).cancelled, true);
  assert.equal(cache.peek("other"), null);
});

test("cache size is bounded and owner/public views are separate across account switches", () => {
  const cache = createResourceCache({ maxEntries: 2 });
  for (let i = 0; i < 3; i++) cache.put(String(i), { ok: true });
  assert.equal(cache.peek("0"), null);
  setProfileAccount(id);
  profileCache.put(profileKey(id, true), { ok: true, profile: profile() });
  assert.equal(getCachedProfile(id, false), null);
  assert.equal(getCachedProfile(other, true), null);
  setProfileAccount(other);
  assert.equal(getCachedProfile(id, true), null);
  assert.equal(profileCache.peek(profileKey(id, true)), null);
  setProfileAccount(null);
});

test("an optimistic action changes immediately, rolls back on failure, and supports an explicit retry", async () => {
  const actions = createOptimisticActions();
  const response = deferred();
  let value = false,
    error = "",
    committed = false;
  const callbacks = {
    apply: () => {
      value = true;
    },
    request: () => response.promise,
    commit: () => {
      committed = true;
    },
    rollback: () => {
      value = false;
    },
    failed: (e) => {
      error = e.message;
    },
  };
  const pending = actions.run("reaction", callbacks);
  assert.equal(value, true);
  assert.equal(committed, false);
  response.reject(new Error("Try again"));
  await pending;
  assert.equal(value, false);
  assert.equal(error, "Try again");
  await actions.run("reaction", { ...callbacks, request: async () => true });
  assert.equal(value, true);
  assert.equal(committed, true);
});

test("an obsolete failure cannot undo a newer intent; rollback uses the last confirmed value", async () => {
  const actions = createOptimisticActions();
  let visible = false,
    confirmed = false,
    errors = 0;
  const first = deferred(),
    second = deferred();
  const run = (value, response) =>
    actions.run("switch", {
      apply: () => {
        visible = value;
      },
      request: () => response.promise,
      confirmed: () => {
        confirmed = value;
      },
      rollback: () => {
        visible = confirmed;
      },
      failed: () => {
        errors++;
      },
    });
  const old = run(true, first);
  const latest = run(false, second);
  first.reject(new Error("old failed"));
  await old;
  assert.equal(visible, false);
  assert.equal(errors, 0);
  second.resolve(true);
  await latest;
  const third = deferred();
  const next = run(true, third);
  assert.equal(visible, true);
  third.reject(new Error("latest failed"));
  await next;
  assert.equal(visible, false);
  assert.equal(errors, 1);
});

test("unmounted optimistic callbacks do not publish late results", async () => {
  const actions = createOptimisticActions();
  const response = deferred();
  let late = 0;
  const pending = actions.run("profile", {
    apply() {},
    request: () => response.promise,
    confirmed: () => late++,
    rollback: () => late++,
    failed: () => late++,
  });
  actions.clear();
  response.resolve(true);
  assert.equal((await pending).cancelled, true);
  assert.equal(late, 0);
});

test("confirmed sign-in warms profile and portfolio once; foreign hover links never prefetch", async (t) => {
  setProfileAccount(null);
  profileCache.clear();
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url) => {
    calls.push(url);
    return {
      ok: true,
      json: async () =>
        url.endsWith("portfolio")
          ? { ok: true, items: [] }
          : { ok: true, profile: profile() },
    };
  });
  const state = {
    phase: "ready",
    source: "server",
    session: { user: { id, role: "student" } },
  };
  syncProfileSession(state);
  syncProfileSession(state);
  await tick();
  assert.equal(calls.length, 2);
  assert.equal(getCachedProfile(id, true).profile.displayName, "Test Student");
  await fetchProfileResult(id, true);
  assert.equal(calls.length, 2);
  preloadProfileHref(
    `https://evil.test/students/${other}`,
    "http://localhost:5173",
  );
  preloadProfileHref("/services", "http://localhost:5173");
  await tick();
  assert.equal(calls.length, 2);
  syncProfileSession({
    phase: "signingOut",
    source: null,
    session: { user: null },
  });
  assert.equal(getCachedProfile(id, true), null);
  syncProfileSession({
    phase: "ready",
    source: "server",
    session: { user: { id, role: "super_admin" } },
  });
  await tick();
  assert.equal(calls.length, 2);
});

test("rapid settings writes serialize and merge separate switches using the committed version without repeated GETs", async (t) => {
  setProfileAccount(id);
  profileCache.put(profileKey(id, true), { ok: true, profile: profile() });
  const first = deferred();
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, init) => {
    calls.push({ url, init });
    const body = JSON.parse(init.body);
    if (calls.length === 1) await first.promise;
    return {
      ok: true,
      json: async () => ({
        ok: true,
        profile: profile({
          version: body.version + 1,
          isPublic: body.isPublic,
          data: body.data,
        }),
      }),
    };
  });
  const a = saveRemoteSettings("privacy", { showRate: false }, { patch: true });
  const b = saveRemoteSettings(
    "privacy",
    { showContact: false },
    { patch: true },
  );
  await tick();
  assert.equal(calls.length, 1);
  first.resolve();
  await Promise.all([a, b]);
  assert.equal(calls.length, 2);
  const body = JSON.parse(calls[1].init.body);
  assert.equal(body.version, 1);
  assert.equal(body.data.settings.privacy.showRate, false);
  assert.equal(body.data.settings.privacy.showContact, false);
  assert.ok(calls.every((call) => call.init.method === "POST"));
  setProfileAccount(null);
});

test("prefetched owner pages and editors render their existing content immediately without replacing the design", async () => {
  const vite = await createServer({
    server: { middlewareMode: true, hmr: false },
    appType: "custom",
    logLevel: "silent",
  });
  try {
    const load = (path) => vite.ssrLoadModule(`/src/${path}`);
    const cache = await load("features/profiles/utils/profileCache.js");
    const { AuthContext } = await load("contexts/AuthContext.js");
    const { default: Student } = await load(
      "features/profiles/StudentProfilePage.jsx",
    );
    const { default: Client } = await load(
      "features/profiles/ClientProfilePage.jsx",
    );
    const { default: Editor } = await load(
      "features/profiles/ProfileEditPage.jsx",
    );
    const { default: Settings } = await load(
      "features/profiles/FreelancerSettings.jsx",
    );
    cache.setProfileAccount(id);
    const render = (Page, props, role) =>
      renderToStaticMarkup(
        React.createElement(
          MemoryRouter,
          null,
          React.createElement(
            AuthContext.Provider,
            {
              value: {
                session: {
                  status: "authenticated",
                  user: {
                    id,
                    role,
                    displayName: "Test Student",
                    accountStatus: "active",
                  },
                },
                accountInformation: { email: "owner@miuegypt.edu.eg" },
              },
            },
            React.createElement(Page, props),
          ),
        ),
      );
    cache.profileCache.put(cache.profileKey(id, true), {
      ok: true,
      profile: profile({
        data: { settings: { account: { phone: "+201000000001" } } },
      }),
    });
    const student = render(
      Student,
      { studentId: id, viewerMode: "owner", simulateDelay: false },
      "student",
    );
    assert.match(student, /Test Student/);
    assert.match(student, /class="profile-hero"/);
    assert.doesNotMatch(student, /Loading profile/);
    const editor = render(
      Editor,
      { profileId: id, role: "student" },
      "student",
    );
    assert.match(editor, /Profile photo/);
    assert.doesNotMatch(editor, /Loading profile/);
    const settings = render(
      Settings,
      { profile: { id, role: "student", displayName: "Test Student" } },
      "student",
    );
    assert.match(settings, /class="freelancer-settings"/);
    assert.match(settings, /settings-account-contact/);
    assert.match(settings, /value="\+201000000001"/);
    cache.profileCache.put(cache.profileKey(id, true), {
      ok: true,
      profile: profile({ role: "CLIENT" }),
    });
    const client = render(
      Client,
      { clientId: id, viewerMode: "owner", simulateDelay: false },
      "client",
    );
    assert.match(client, /Test Student/);
    assert.doesNotMatch(client, /Loading profile/);
    cache.profileCache.put(cache.profileKey(id, false), {
      ok: true,
      profile: profile({ role: "CLIENT" }),
    });
    const wrongRole = render(
      Student,
      { studentId: id, viewerMode: "visitor", simulateDelay: false },
      "student",
    );
    assert.doesNotMatch(wrongRole, /class="profile-hero"/);
  } finally {
    await vite.close();
  }
});

test("profile edits preview immediately, canonical reads stay confirmed, and a failed save rolls back", async (t) => {
  setProfileAccount(id);
  profileCache.put(profileKey(id, true), {
    ok: true,
    profile: profile({ data: { headline: "Original" } }),
  });
  const response = deferred();
  t.mock.method(globalThis, "fetch", async () => response.promise);
  const pending = saveServerProfile({
    version: 0,
    isPublic: false,
    data: { headline: "Immediate" },
    optimistic: true,
  });
  assert.equal(getCachedProfile(id, true).profile.data.headline, "Immediate");
  assert.equal(
    (await fetchOwnServerProfile()).data.headline,
    "Original",
    "other writes must never consume an unconfirmed preview",
  );
  response.resolve({
    ok: false,
    status: 400,
    json: async () => ({ ok: false, errors: { form: "Invalid headline" } }),
  });
  assert.equal((await pending).ok, false);
  assert.equal(getCachedProfile(id, true).profile.data.headline, "Original");
  setProfileAccount(null);
});

test("optimistic profile success keeps the returned version and sign-out removes pending previews", async (t) => {
  setProfileAccount(id);
  profileCache.put(profileKey(id, true), { ok: true, profile: profile() });
  const response = deferred();
  t.mock.method(globalThis, "fetch", async () => response.promise);
  const pending = saveServerProfile({
    version: 0,
    isPublic: true,
    data: { headline: "New" },
    identity: { firstName: "New", lastName: "Name" },
    optimistic: true,
  });
  assert.equal(getCachedProfile(id, true).profile.displayName, "New Name");
  response.resolve({
    ok: true,
    json: async () => ({
      ok: true,
      profile: profile({
        version: 1,
        displayName: "New Name",
        isPublic: true,
        data: { headline: "New" },
      }),
    }),
  });
  assert.equal((await pending).ok, true);
  assert.equal(getCachedProfile(id, true).profile.version, 1);
  const late = deferred();
  t.mock.method(globalThis, "fetch", async () => late.promise);
  const old = saveServerProfile({
    version: 1,
    isPublic: true,
    data: { headline: "Pending private" },
    optimistic: true,
  });
  setProfileAccount(other);
  late.resolve({
    ok: true,
    json: async () => ({ ok: true, profile: profile({ version: 2 }) }),
  });
  assert.equal((await old).cancelled, true);
  assert.equal(getCachedProfile(id, true), null);
  setProfileAccount(null);
});
