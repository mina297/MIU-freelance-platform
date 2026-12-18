import test from "node:test";
import assert from "node:assert/strict";
import { createAuthApi, serverAccount } from "../features/auth/authApi.js";

const raw = (changes = {}) => ({
  id: "server-user",
  displayName: "Demo Client",
  email: "demo@example.test",
  role: "CLIENT",
  accountStatus: "ACTIVE",
  verificationStatus: "PENDING",
  country: "Egypt",
  ...changes,
});
const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status });

test("server account mapping permits only known active roles and strips credentials", () => {
  for (const [role, mapped] of [
    ["STUDENT", "student"],
    ["CLIENT", "client"],
    ["ADMIN", "super_admin"],
  ]) {
    const account = serverAccount(
      raw({ role, passwordHash: "private", token: "private" }),
    );
    assert.equal(account.role, mapped);
    assert.equal(account.verificationStatus, "pending");
    assert.equal(account.passwordHash, undefined);
    assert.equal(account.token, undefined);
  }
  for (const value of [
    null,
    {},
    raw({ role: "toString" }),
    raw({ role: "COMMITTEE" }),
    raw({ accountStatus: "SUSPENDED" }),
    raw({ verificationStatus: "UNKNOWN" }),
    raw({ email: null }),
  ]) {
    assert.equal(serverAccount(value), null);
  }
  assert.equal(
    serverAccount(raw({ verificationStatus: "REJECTED" })).verificationStatus,
    "rejected",
  );
});

test("Login sends only normalized email/exact password and uses the browser cookie transport", async () => {
  const api = createAuthApi({
    fetchImpl: async (url, options) => {
      assert.equal(url, "/api/v1/auth/login");
      assert.equal(options.credentials, "same-origin");
      assert.equal(options.cache, "no-store");
      assert.equal(options.headers.Cookie, undefined);
      assert.equal(options.headers.Authorization, undefined);
      assert.deepEqual(JSON.parse(options.body), {
        email: "demo@example.test",
        password: " old ",
      });
      return json({ ok: true, user: raw() });
    },
  });
  const result = await api.login({
    email: " DEMO@EXAMPLE.TEST ",
    password: " old ",
    role: "ADMIN",
    confirmPassword: "",
  });
  assert.equal(result.ok, true);
  assert.equal(result.user.role, "client");
});

test("invalid Login input makes no request and does not apply registration-only domain/strength rules", async () => {
  const api = createAuthApi({
    fetchImpl: () => assert.fail("Invalid input must not be sent"),
  });
  for (const value of [
    null,
    {},
    { email: {}, password: "x" },
    { email: "a@example.test", password: {} },
    { email: "x".repeat(255), password: "x" },
    { email: "a@example.test", password: "x".repeat(129) },
  ]) {
    assert.equal((await api.login(value)).ok, false);
  }
});

test("current-user/Logout handle unauthorized, server failure and malformed responses without exposing details", async () => {
  const unauthorized = createAuthApi({
    fetchImpl: async () => json({ ok: false }, 401),
  });
  assert.equal((await unauthorized.currentUser()).unauthenticated, true);
  assert.match(
    (await unauthorized.login({ email: raw().email, password: "x" })).errors
      .form,
    /incorrect/,
  );
  const outage = createAuthApi({
    fetchImpl: async () =>
      json({ errors: { form: "private database URL" } }, 500),
  });
  for (const result of [
    await outage.currentUser(),
    await outage.logout(),
    await outage.login({ email: raw().email, password: "x" }),
  ]) {
    assert.equal(result.ok, false);
    assert.ok(!JSON.stringify(result).includes("private"));
  }
  assert.equal(
    (
      await createAuthApi({
        fetchImpl: async () => new Response("bad JSON"),
      }).currentUser()
    ).ok,
    false,
  );
  assert.match(
    (
      await createAuthApi({ fetchImpl: async () => json({}, 429) }).login({
        email: raw().email,
        password: "x",
      })
    ).errors.form,
    /Too many/,
  );
});

test("Logout posts an empty object and current-user requests have no identity parameters", async () => {
  const paths = [];
  const api = createAuthApi({
    fetchImpl: async (url, options) => {
      paths.push(url);
      if (url.endsWith("/logout")) {
        assert.equal(options.method, "POST");
        assert.deepEqual(JSON.parse(options.body), {});
        return json({ ok: true });
      }
      assert.equal(options.method, "GET");
      assert.equal(options.body, undefined);
      return json({ ok: true, user: raw() });
    },
  });
  assert.equal((await api.logout()).ok, true);
  assert.equal((await api.currentUser()).ok, true);
  assert.deepEqual(paths, ["/api/v1/auth/logout", "/api/v1/users/me"]);
});

test("auth requests time out and cancel obsolete hydration without leaking tokens", async () => {
  const api = createAuthApi({
    timeoutMs: 10,
    fetchImpl: async (url, { signal }) => {
      await new Promise((resolve, reject) =>
        signal.addEventListener("abort", () => reject(new Error("aborted"))),
      );
    },
  });
  assert.equal((await api.currentUser()).ok, false);
  const controller = new AbortController();
  const pending = api.currentUser({ signal: controller.signal });
  controller.abort();
  assert.equal((await pending).ok, false);
});
