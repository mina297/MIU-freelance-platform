const { test } = require("node:test");
const assert = require("node:assert/strict");
const { once } = require("node:events");
const { createAuthLimits } = require("../src/features/auth/authLimits");
const { trustedProxySetting } = require("../src/features/auth/trustedProxy");
const { createApp, createMemoryRateLimitStore } = require("./helpers/testApp");
const { createPostgresRateLimitStore } = require("../src/features/auth/rateLimitStore");
const secret = "policy-test-only-shared-secret-0000000000";

test("five rolling failures are scoped to email/IP; success clears failures and other IPs are not locked out", async () => {
  let now = 10000;
  const store = createMemoryRateLimitStore({ now: () => now });
  const limits = createAuthLimits({ store, secret });
  for (let i = 0; i < 5; i++) {
    const lease = await limits.reserveLogin("demo@example.test", "192.0.2.1");
    assert.equal(lease.allowed, true); await limits.settleLogin(lease, "failure"); now += 1000;
  }
  assert.equal((await limits.reserveLogin("demo@example.test", "192.0.2.1")).allowed, false);
  const other = await limits.reserveLogin("demo@example.test", "192.0.2.2");
  assert.equal(other.allowed, true); await limits.settleLogin(other, "success");
  now = 910000;
  const oneExpired = await limits.reserveLogin("demo@example.test", "192.0.2.1");
  assert.equal(oneExpired.allowed, true); await limits.settleLogin(oneExpired, "failure");
  assert.equal((await limits.reserveLogin("demo@example.test", "192.0.2.1")).allowed, false);
  now += 1000;
  const succeeds = await limits.reserveLogin("demo@example.test", "192.0.2.1");
  assert.equal(succeeds.allowed, true); await limits.settleLogin(succeeds, "success");
  for (let i = 0; i < 8; i++) {
    const next = await limits.reserveLogin("demo@example.test", "192.0.2.1");
    assert.equal(next.allowed, true); await limits.settleLogin(next, "success");
  }
});

test("parallel login admission cannot bypass the five-attempt budget and abandoned leases expire", async () => {
  let now = 0;
  const limits = createAuthLimits({ store: createMemoryRateLimitStore({ now: () => now }), secret });
  const leases = await Promise.all(Array.from({ length: 10 }, () => limits.reserveLogin("demo@example.test", "192.0.2.1")));
  assert.equal(leases.filter(lease => lease.allowed).length, 5);
  now = 60001;
  assert.equal((await limits.reserveLogin("demo@example.test", "192.0.2.1")).allowed, true);
  assert.equal(await limits.settleLogin(leases[0], "success"), false);
});

test("trusted proxies require explicit addresses/CIDRs, never blanket trust or arbitrary forwarded headers", () => {
  assert.equal(trustedProxySetting(undefined), false);
  assert.deepEqual(trustedProxySetting("127.0.0.1/32,::1/128"), ["127.0.0.1/32", "::1/128"]);
  for (const value of ["true", "1", "loopback", "0.0.0.0/0", "::/0", "10.0.0.1/99", "evil.test"])
    assert.throws(() => trustedProxySetting(value));
});

test("registration admits five requests per IP, ignores spoofed IP headers and releases slots when they expire", async () => {
  let now = 0;
  const server = createApp({ getPrisma: () => assert.fail("Invalid requests must not touch account storage"),
    rateLimitStore: createMemoryRateLimitStore({ now: () => now }) }).listen(0, "127.0.0.1");
  try {
    await once(server, "listening");
    const send = () => fetch(`http://127.0.0.1:${server.address().port}/api/v1/auth/register`, {
      method: "POST", headers: { "Content-Type": "application/json", "X-Forwarded-For": `192.0.2.${now % 200}` }, body: "{}" });
    for (let i = 0; i < 5; i++) { now++; assert.equal((await send()).status, 400); }
    const blocked = await send(); assert.equal(blocked.status, 429);
    assert.equal((await blocked.json()).code, "RATE_LIMITED");
    assert.ok(Number(blocked.headers.get("retry-after")) > 0);
    now += 900000;
    assert.equal((await send()).status, 400);
  } finally { await new Promise(resolve => server.close(resolve)); }
});

test("forgot identifier throttling precedes lookup and shares normalized identifiers across trusted proxy IPs", async () => {
  let now = Date.now();
  const queried = [];
  const store = createMemoryRateLimitStore({ now: () => now });
  const server = createApp({ rateLimitStore: store, trustedProxies: "127.0.0.1/32",
    mailer: { send: async () => {} }, getPrisma: () => ({ user: { findUnique: async ({ where }) => { queried.push(where.email); return null; } } }),
  }).listen(0, "127.0.0.1");
  try {
    await once(server, "listening");
    const send = (email, ip) => fetch(`http://127.0.0.1:${server.address().port}/api/v1/auth/forgot-password`, {
      method: "POST", headers: { "Content-Type": "application/json", "X-Forwarded-For": ip }, body: JSON.stringify({ email }) });
    for (const email of ["known@example.test", "unknown@example.test"]) {
      assert.equal((await send(email, "192.0.2.1")).status, 200);
      const blocked = await send(` ${email.toUpperCase()} `, "192.0.2.2");
      assert.equal(blocked.status, 429); assert.equal(blocked.headers.get("retry-after"), "60");
      assert.equal((await blocked.json()).code, "RATE_LIMITED");
    }
    now += 60000;
    assert.equal((await send("unknown@example.test", "192.0.2.3")).status, 200);
    assert.equal(queried.filter(email => email === "unknown@example.test").length, 2);
  } finally { await new Promise(resolve => server.close(resolve)); }
});

test("Login independently caps accepted JSON requests per IP before credential validation", async () => {
  let now = 1000;
  const server = createApp({ getPrisma: () => assert.fail("Malformed credentials should not access account storage"),
    rateLimitStore: createMemoryRateLimitStore({ now: () => now }) }).listen(0, "127.0.0.1");
  try {
    await once(server, "listening");
    const send = () => fetch(`http://127.0.0.1:${server.address().port}/api/v1/auth/login`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
    for (let index = 0; index < 30; index++) assert.equal((await send()).status, 400);
    assert.equal((await send()).status, 429);
    now += 900000;
    assert.equal((await send()).status, 400);
  } finally { await new Promise(resolve => server.close(resolve)); }
});

test("the application fails closed if its shared rate-limit storage is unavailable", async () => {
  const { createApp: productionApp } = require("../src/app");
  const server = productionApp({ rateLimitSecret: secret, getPrisma: () => { throw new Error("private database URL"); } }).listen(0, "127.0.0.1");
  try {
    await once(server, "listening");
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/v1/auth/register`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
    assert.equal(response.status, 500); assert.ok(!(await response.text()).includes("private"));
  } finally { await new Promise(resolve => server.close(resolve)); }
});

test("a burst of sign-ins from one address is admitted up to the limit and never fails", async () => {
  // Compare-and-swap table with a network delay: only one stale-free write lands per round.
  const rows = new Map();
  const prisma = {
    $executeRaw: async () => 0,
    $queryRaw: async (sql, key, events, expiresAt, before) => {
      await new Promise(resolve => setTimeout(resolve, 1));
      if (sql[0].startsWith("SELECT")) return [{ events: JSON.parse(rows.get(key) ?? "[]"), now: new Date() }];
      if (rows.has(key) && rows.get(key) !== before) return [];
      rows.set(key, events);
      return [{ key }];
    },
  };
  const store = createPostgresRateLimitStore(() => prisma);
  const limits = createAuthLimits({ store, secret: "s".repeat(32), loginLimit: { maxAttempts: 30 } });
  const results = await Promise.all(Array.from({ length: 40 }, () => limits.admitLoginIP("203.0.113.7")));
  assert.equal(results.filter(result => result.allowed).length, 30);
  assert.equal(results.filter(result => !result.allowed).length, 10);
});
