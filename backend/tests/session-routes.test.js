const assert = require("node:assert/strict");
const { once } = require("node:events");
const { createHash } = require("node:crypto");
const { test } = require("node:test");
const { createApp } = require("./helpers/testApp");
const { SESSION_IDLE_MS } = require("../src/features/auth/sessions");

const token = "ab".repeat(32);
const cookie = `miu_session=${token}`;
const hash = createHash("sha256").update(token).digest("hex");
const user = { id: "own-id", firstName: "Demo", lastName: "Client", email: "demo@example.test",
  role: "CLIENT", accountStatus: "ACTIVE", verificationStatus: "PENDING",
  country: "Egypt", emailSubscription: false, passwordHash: "private-value" };
const active = () => ({ id: "session-id", revokedAt: null,
  expiresAt: new Date(Date.now() + 3600000), lastSeenAt: new Date(), user });

async function withServer(options, run, trustedProxy = false) {
  const app = createApp({ secureCookies: false, ...options });
  if (trustedProxy) app.set("trust proxy", "loopback");
  const server = app.listen(0, "127.0.0.1");
  try {
    await once(server, "listening");
    const base = `http://127.0.0.1:${server.address().port}/api/v1`;
    await run((path, init = {}) => fetch(`${base}${path}`, init));
  } finally {
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
}
const logout = (body = {}, headers = {}) => ({ method: "POST",
  headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body) });

test("users/me resolves only the cookie owner, returns safe current fields and touches activity", async () => {
  let touched = 0;
  await withServer({ getPrisma: () => ({ session: {
    findUnique: async ({ where }) => { assert.deepEqual(where, { tokenHash: hash }); return active(); },
    updateMany: async () => { touched++; return { count: 1 }; },
  } }) }, async request => {
    const response = await request("/users/me?userId=someone-else", { headers: { Cookie: cookie } });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.equal(response.headers.get("set-cookie"), null);
    const body = await response.json();
    assert.equal(body.user.id, "own-id");
    assert.equal(body.user.displayName, "Demo Client");
    assert.equal(body.user.verificationStatus, "PENDING");
    assert.equal(body.user.passwordHash, undefined);
    assert.ok(!JSON.stringify(body).includes(token));
    assert.equal(touched, 1);
  });
});

test("users/me requires one valid cookie and ignores bearer/query tokens", async () => {
  await withServer({ getPrisma: () => assert.fail("No valid cookie: no database access") }, async request => {
    for (const headers of [{}, { Cookie: "miu_session=bad" },
      { Cookie: `${cookie}; ${cookie}` }, { Authorization: `Bearer ${token}` }]) {
      const response = await request(`/users/me?token=${token}`, { headers });
      assert.equal(response.status, 401);
      assert.equal((await response.json()).code, "UNAUTHENTICATED");
      assert.match(response.headers.get("set-cookie"), /^miu_session=;/);
    }
  });
});

test("users/me treats missing, expired, revoked, idle and suspended sessions as unauthenticated", async () => {
  for (const session of [null, { ...active(), expiresAt: new Date(0) },
    { ...active(), revokedAt: new Date() },
    { ...active(), lastSeenAt: new Date(Date.now() - SESSION_IDLE_MS - 1000) },
    { ...active(), user: { ...user, accountStatus: "SUSPENDED" } }]) {
    await withServer({ getPrisma: () => ({ session: { findUnique: async () => session } }) }, async request => {
      const response = await request("/users/me", { headers: { Cookie: cookie } });
      assert.equal(response.status, 401);
      assert.deepEqual(await response.json(), { ok: false, code: "UNAUTHENTICATED",
        errors: { form: "Sign in to continue." } });
    });
  }
});

test("logout revokes only the cookie hash and returns idempotent success", async () => {
  let calls = 0;
  await withServer({ getPrisma: () => ({ session: {
    updateMany: async ({ where, data }) => {
      assert.deepEqual(where, { tokenHash: hash, revokedAt: null });
      assert.ok(data.revokedAt instanceof Date);
      calls++;
      return { count: calls === 1 ? 1 : 0 };
    },
  } }) }, async request => {
    for (let i = 0; i < 2; i++) {
      const response = await request("/auth/logout", logout({}, { Cookie: cookie }));
      assert.equal(response.status, 200);
      assert.deepEqual(await response.json(), { ok: true });
      assert.match(response.headers.get("set-cookie"), /^miu_session=;/);
      assert.match(response.headers.get("set-cookie"), /HttpOnly/);
      assert.equal(response.headers.get("cache-control"), "no-store");
    }
    assert.equal(calls, 2);
  });
});

test("logout without a valid cookie succeeds without touching the database", async () => {
  await withServer({ getPrisma: () => assert.fail("Missing/malformed cookies need no storage") }, async request => {
    for (const headers of [{}, { Cookie: "miu_session=bad" }]) {
      const response = await request("/auth/logout", logout({}, headers));
      assert.equal(response.status, 200);
      assert.deepEqual(await response.json(), { ok: true });
    }
    assert.equal((await request("/auth/logout", { headers: { Cookie: cookie } })).status, 404);
  });
});

test("session routes reject cross-site origins and logout identity fields before storage access", async () => {
  await withServer({ getPrisma: () => assert.fail("Rejected requests must not access storage") }, async request => {
    for (const headers of [{ Origin: "https://attacker.example.test" }, { "Sec-Fetch-Site": "cross-site" }]) {
      assert.equal((await request("/users/me", { headers: { Cookie: cookie, ...headers } })).status, 403);
      assert.equal((await request("/auth/logout", logout({}, headers))).status, 403);
    }
    for (const body of [{ userId: "another-user" }, { token }, null, []]) {
      assert.equal((await request("/auth/logout", logout(body, { Cookie: cookie }))).status, 400);
    }
    assert.equal((await request("/auth/logout", logout({}, { "Content-Type": "text/plain" }))).status, 415);
  });
});

test("session routes enforce secure cookie transport and clear matching production cookies", async () => {
  await withServer({ secureCookies: true, allowedOrigins: ["https://app.example.test"],
    getPrisma: () => assert.fail("No valid secure cookie supplied"),
  }, async request => {
    assert.equal((await request("/users/me")).status, 403);
    const response = await request("/auth/logout", logout({}, {
      Origin: "https://app.example.test", "X-Forwarded-Proto": "https",
    }));
    assert.equal(response.status, 200);
    const cleared = response.headers.get("set-cookie");
    assert.match(cleared, /^__Host-miu_session=;/);
    assert.match(cleared, /; Secure/);
    assert.match(cleared, /; HttpOnly/);
    assert.ok(!cleared.includes("Domain="));
  }, true);
});

test("storage failure on me or logout is sanitized and never claims successful authentication/revocation", async () => {
  const fail = async () => { throw new Error("private database details"); };
  await withServer({ getPrisma: () => ({ session: { findUnique: fail, updateMany: fail } }) }, async request => {
    for (const [path, options] of [["/users/me", { headers: { Cookie: cookie } }],
      ["/auth/logout", logout({}, { Cookie: cookie })]]) {
      const response = await request(path, options);
      assert.equal(response.status, 500);
      assert.deepEqual(await response.json(), {
        ok: false, errors: { form: "Unable to complete the request. Try again later." },
      });
      assert.match(response.headers.get("set-cookie"), /^miu_session=;/);
    }
  });
});
