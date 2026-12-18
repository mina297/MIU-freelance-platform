import test from "node:test";
import assert from "node:assert/strict";
import { createServerSession } from "../features/auth/serverSession.js";

const user = (changes = {}) => ({
  id: "server-user",
  displayName: "Demo Client",
  role: "client",
  accountStatus: "active",
  verificationStatus: "pending",
  email: "demo@example.test",
  country: "Egypt",
  ...changes,
});
const missing = () => ({ ok: false, unauthenticated: true });
function api() {
  let current = null;
  return {
    login: async () => {
      current = user();
      return { ok: true, user: current };
    },
    currentUser: async () =>
      current ? { ok: true, user: current } : missing(),
    logout: async () => {
      current = null;
      return { ok: true };
    },
  };
}
function deferred() {
  let resolve;
  const promise = new Promise((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

test("restore, confirmed login and logout keep identity private and restore through the server", async () => {
  const transport = api();
  const session = createServerSession({ api: transport });
  assert.equal(session.getSnapshot().phase, "loading");
  await session.restore();
  assert.equal(session.getSnapshot().session.status, "anonymous");
  assert.equal((await session.login({})).ok, true);
  assert.equal(session.getSnapshot().source, "server");
  assert.deepEqual(session.getSnapshot().accountInformation, {
    email: user().email,
    country: "Egypt",
  });
  assert.equal(session.getSnapshot().session.user.email, undefined);
  const refreshed = createServerSession({ api: transport });
  await refreshed.restore();
  assert.equal(refreshed.getSnapshot().session.user.id, user().id);
  await session.logout();
  await refreshed.restore();
  assert.equal(refreshed.getSnapshot().session.status, "expired");
  assert.equal(refreshed.getSnapshot().session.user, null);
});

test("login grants access immediately, then revokes it if the cookie identity is not confirmed", async () => {
  for (const confirmed of [
    missing(),
    { ok: true, user: user({ id: "different-user" }) },
  ]) {
    let cleaned = 0;
    const session = createServerSession({
      api: {
        login: async () => ({ ok: true, user: user() }),
        currentUser: async () => confirmed,
        logout: async () => {
          cleaned++;
          return { ok: true };
        },
      },
    });
    assert.equal((await session.login({})).ok, true);
    await new Promise((done) => setTimeout(done, 0));
    assert.equal(cleaned, 1);
    assert.notEqual(session.getSnapshot().session.status, "authenticated");
    assert.equal(session.getSnapshot().session.user, null);
  }
});

test("focus and route revalidation keep the mounted page ready until the server responds", async () => {
  const transport = api();
  const session = createServerSession({ api: transport });
  await session.login({});
  const response = deferred();
  transport.currentUser = async () => response.promise;
  const refresh = session.restore();
  assert.equal(session.getSnapshot().phase, "ready");
  assert.equal(session.getSnapshot().session.user.id, user().id);
  assert.equal(
    session.restore(),
    refresh,
    "focus/visibility events share one check",
  );
  response.resolve(missing());
  await refresh;
  assert.equal(session.getSnapshot().session.status, "expired");
  assert.equal(session.getSnapshot().session.user, null);
});

test("stale hydration cannot overwrite a later login", async () => {
  const old = deferred();
  let reads = 0;
  const session = createServerSession({
    api: {
      ...api(),
      currentUser: async () =>
        ++reads === 1 ? old.promise : { ok: true, user: user() },
    },
  });
  const hydration = session.restore();
  await Promise.resolve();
  const login = session.login({});
  old.resolve({
    ok: true,
    user: user({ id: "old-admin", role: "super_admin" }),
  });
  await hydration;
  await login;
  assert.equal(session.getSnapshot().session.user.id, "server-user");
});

test("security changes discard pre-change session reads and make a fresh server check", async () => {
  for (const fresh of [
    missing(),
    { ok: true, user: user({ id: "another-session" }) },
  ]) {
    const stale = deferred();
    let reads = 0;
    let signal;
    const identities = [];
    const session = createServerSession({
      api: {
        ...api(),
        currentUser: async (options) => {
          if (++reads === 1) {
            signal = options.signal;
            return stale.promise;
          }
          return fresh;
        },
      },
      onAuthenticated: (identity) => identities.push(identity.id),
    });
    const oldRead = session.restore();
    await Promise.resolve();
    const refreshed = session.revalidateAfterSecurityChange();
    assert.equal(signal.aborted, true);
    assert.equal(session.getSnapshot().session.user, null);
    // Even a transport ignoring abort must not publish its stale response.
    stale.resolve({ ok: true, user: user() });
    assert.equal((await oldRead).cancelled, true);
    await refreshed;
    assert.equal(reads, 2);
    assert.equal(session.getSnapshot().session.user?.id, fresh.user?.id);
    assert.deepEqual(identities, fresh.ok ? [fresh.user.id] : []);
  }
});

test("Logout waits for an in-flight login and late results cannot resurrect its identity", async () => {
  const response = deferred();
  let loggedOut = false;
  let profiles = 0;
  const session = createServerSession({
    api: {
      ...api(),
      login: async () => response.promise,
      logout: async () => {
        loggedOut = true;
        return { ok: true };
      },
    },
    onAuthenticated: () => profiles++,
  });
  const login = session.login({});
  await Promise.resolve();
  const logout = session.logout();
  assert.equal(loggedOut, false);
  response.resolve({ ok: true, user: user() });
  assert.equal((await login).cancelled, true);
  await logout;
  assert.equal(loggedOut, true);
  assert.equal(profiles, 0);
  assert.equal(session.getSnapshot().session.status, "anonymous");
});

test("failed credentials clear a prior session rather than preserving privilege", async () => {
  const transport = api();
  const session = createServerSession({ api: transport });
  await session.login({});
  transport.login = async () => ({
    ok: false,
    errors: { form: "Incorrect credentials" },
  });
  assert.equal((await session.login({})).ok, false);
  assert.equal(session.getSnapshot().session.user, null);
  assert.equal((await transport.currentUser()).unauthenticated, true);
});

test("unconfirmed logout fails closed, does not restore on focus, and retries revocation", async () => {
  const transport = api();
  const session = createServerSession({ api: transport });
  await session.login({});
  transport.logout = async () => ({ ok: false });
  await session.logout();
  assert.equal(session.getSnapshot().phase, "error");
  assert.equal(session.getSnapshot().session.user, null);
  assert.equal((await session.restore()).pending, true);
  assert.equal(session.getSnapshot().phase, "error");
  transport.logout = async () => ({ ok: true });
  await session.retry();
  assert.equal(session.getSnapshot().phase, "ready");
  assert.equal(session.getSnapshot().session.status, "anonymous");
});

test("session-check outages fail closed and a retry can recover without local account fallback", async () => {
  const transport = api();
  transport.currentUser = async () => {
    throw new Error("Offline");
  };
  const session = createServerSession({ api: transport });
  await session.restore();
  assert.equal(session.getSnapshot().phase, "error");
  assert.equal(session.getSnapshot().session.user, null);
  transport.currentUser = async () => missing();
  await session.retry();
  assert.equal(session.getSnapshot().phase, "ready");
});

test("explicit previews revoke the server cookie first and do not replace real authentication on refresh", async () => {
  const transport = api();
  let cleared = false;
  transport.logout = async () => {
    cleared = true;
    return { ok: true };
  };
  const session = createServerSession({ api: transport });
  await session.preview(async () => {
    assert.equal(cleared, true);
    return { ok: true, user: user({ id: "preview-user" }) };
  });
  assert.equal(session.getSnapshot().source, "preview");
  transport.currentUser = () =>
    assert.fail("Preview sessions must not restore server identities");
  await session.restore();
  assert.equal(session.getSnapshot().session.user.id, "preview-user");
});
