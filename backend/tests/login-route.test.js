const assert = require("node:assert/strict");
const { once } = require("node:events");
const { createHash } = require("node:crypto");
const { test, before } = require("node:test");
const { createApp } = require("./helpers/testApp");
const { hashPassword } = require("../src/features/auth/passwords");
const { readSessionCookie } = require("../src/features/auth/sessionCookie");

const credentials = { email: "demo@example.test", password: "FictionalCookie123!" };
let account;
before(async () => {
  account = { id: "fictional-id", firstName: "Demo", lastName: "Client",
    email: credentials.email, role: "CLIENT", country: "Egypt", emailSubscription: false,
    accountStatus: "ACTIVE", verificationStatus: "PENDING",
    passwordHash: await hashPassword(credentials.password) };
});

function database(record = account) {
  const writes = [];
  const revoked = [];
  const prisma = {
    user: { findUnique: async () => record },
    session: {
      create: async ({ data }) => { writes.push(data); return { expiresAt: data.expiresAt }; },
      updateMany: async ({ where }) => { revoked.push(where.tokenHash); return { count: 1 }; },
    },
    // createVerifiedSession: one INSERT ... SELECT that re-checks the account.
    // Template values, in order: id, tokenHash, lastSeenAt, expiresAt, userId, version.
    $queryRaw: async (_strings, ...values) => {
      if (!record || record.accountStatus !== "ACTIVE" || (record.credentialVersion ?? 0) !== values[5]) return [];
      writes.push({ tokenHash: values[1], userId: values[4] });
      return [{ id: values[0] }];
    },
    $transaction: async callback => callback(prisma),
  };
  return { prisma, writes, revoked };
}

async function withServer(options, run, trustedProxy = false) {
  const app = createApp(options);
  // Test-only simulation of a specifically trusted local TLS terminator.
  if (trustedProxy) app.set("trust proxy", "loopback");
  const server = app.listen(0, "127.0.0.1");
  try {
    await once(server, "listening");
    const base = `http://127.0.0.1:${server.address().port}/api/v1/auth`;
    await run((values, headers = {}, path = "/login", raw = false) => fetch(`${base}${path}`, {
      method: "POST", headers: { "Content-Type": "application/json", ...headers },
      body: raw ? values : JSON.stringify(values),
    }));
  } finally {
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
}

test("Login HTTP returns safe account data and a fresh HttpOnly cookie, replacing the old session", async () => {
  const { prisma, writes, revoked } = database();
  const oldToken = "ab".repeat(32);
  await withServer({ getPrisma: () => prisma }, async post => {
    const response = await post(credentials, { Cookie: `miu_session=${oldToken}` });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("cache-control"), "no-store");
    const cookie = response.headers.get("set-cookie");
    assert.match(cookie, /^miu_session=[a-f0-9]{64};/);
    assert.match(cookie, /HttpOnly/);
    assert.match(cookie, /SameSite=Lax/);
    assert.match(cookie, /Path=\//);
    assert.match(cookie, /Expires=/);
    assert.ok(!cookie.includes("Domain="));
    assert.ok(!cookie.includes("Secure"));
    const token = cookie.split(";")[0].split("=")[1];
    assert.notEqual(token, oldToken);
    assert.equal(writes.length, 1);
    assert.equal(writes[0].tokenHash, createHash("sha256").update(token).digest("hex"));
    assert.deepEqual(revoked, [createHash("sha256").update(oldToken).digest("hex")]);
    const body = await response.json();
    assert.equal(body.ok, true);
    assert.equal(body.user.id, account.id);
    assert.equal(body.user.verificationStatus, "PENDING");
    for (const secret of [token, account.passwordHash, credentials.password]) {
      assert.ok(!JSON.stringify(body).includes(secret));
    }
  });
});

test("missing, wrong and suspended credentials return 401 without issuing a session", async () => {
  let expected;
  for (const [record, input] of [
    [null, credentials], [account, { ...credentials, password: "Wrong123!" }],
    [{ ...account, accountStatus: "SUSPENDED" }, credentials],
  ]) {
    const { prisma, writes } = database(record);
    await withServer({ getPrisma: () => prisma }, async post => {
      const response = await post(input);
      assert.equal(response.status, 401);
      const body = await response.json();
      expected ??= body;
      assert.deepEqual(body, expected);
      assert.equal(writes.length, 0);
      assert.match(response.headers.get("set-cookie"), /^miu_session=;/);
    });
  }
});

test("Login rejects malformed/oversized input and untrusted browser origins before database access", async () => {
  await withServer({ getPrisma: () => assert.fail("Rejected requests must not initialize Prisma") }, async post => {
    for (const [body, headers, status, raw] of [
      [{ ...credentials, role: "ADMIN" }, {}, 400],
      ["{", {}, 400, true],
      [{ text: "x".repeat(17000) }, {}, 413],
      [credentials, { "Content-Type": "text/plain" }, 415],
      [credentials, { Origin: "https://attacker.example.test" }, 403],
      [credentials, { Origin: "null" }, 403],
      [credentials, { "Sec-Fetch-Site": "cross-site" }, 403],
    ]) {
      assert.equal((await post(body, headers, "/login", raw)).status, status);
    }
    assert.equal((await post({}, { Origin: "https://attacker.example.test" }, "/register")).status, 403);
  });
});

test("Login rate limit ignores forged forwarded IPs and expires its fixed window", async () => {
  let time = 1000;
  await withServer({ getPrisma: () => assert.fail("Invalid input must not reach Prisma"),
    loginLimit: { maxAttempts: 2, windowMs: 15000, now: () => time },
  }, async post => {
    assert.equal((await post({}, { "X-Forwarded-For": "192.0.2.1" })).status, 400);
    assert.equal((await post({}, { "X-Forwarded-For": "192.0.2.2" })).status, 400);
    const limited = await post({});
    assert.equal(limited.status, 429);
    assert.equal(limited.headers.get("retry-after"), "15");
    time += 15001;
    assert.equal((await post({})).status, 400);
  });
});

test("secure deployment cookies require HTTPS and use host-only Secure attributes", async () => {
  const { prisma } = database();
  await withServer({ getPrisma: () => prisma, secureCookies: true,
    allowedOrigins: ["https://app.example.test"],
  }, async post => {
    const blocked = await post(credentials, { Origin: "https://app.example.test" });
    assert.equal(blocked.status, 403);
    const response = await post(credentials, {
      Origin: "https://app.example.test", "X-Forwarded-Proto": "https",
    });
    assert.equal(response.status, 200);
    const cookie = response.headers.get("set-cookie");
    assert.match(cookie, /^__Host-miu_session=[a-f0-9]{64};/);
    assert.match(cookie, /; Secure/);
    assert.match(cookie, /; HttpOnly/);
    assert.match(cookie, /; SameSite=Lax/);
    assert.ok(!cookie.includes("Domain="));
  }, true);
});

test("storage failures return sanitized 500 responses and no usable session cookie", async () => {
  const { prisma } = database();
  prisma.$queryRaw = async () => { throw new Error("private connection URL and token"); };
  await withServer({ getPrisma: () => prisma }, async post => {
    const response = await post(credentials);
    assert.equal(response.status, 500);
    assert.deepEqual(await response.json(), {
      ok: false, errors: { form: "Unable to complete the request. Try again later." },
    });
    assert.match(response.headers.get("set-cookie"), /^miu_session=;/);
  });
});

test("session cookie parsing rejects duplicate or malformed cookie values", () => {
  const token = "ab".repeat(32);
  for (const header of ["", "miu_session=bad", `miu_session=${token}; miu_session=${token}`,
    `miu_session=%61${token.slice(1)}`]) {
    assert.equal(readSessionCookie({ get: () => header }, "miu_session"), null);
  }
  assert.equal(readSessionCookie({ get: () => `other=x; miu_session=${token}` }, "miu_session"), token);
});
