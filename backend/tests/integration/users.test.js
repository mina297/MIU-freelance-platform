const assert = require("node:assert/strict");
const { randomUUID, createHash } = require("node:crypto");
const { once } = require("node:events");
const { test, after, beforeEach } = require("node:test");
const { assertTestDatabase } = require("../../scripts/test-database-env");
const { hashDemoPassword } = require("../../prisma/seed");
const { registerUser } = require("../../src/features/auth/registerUser");
const { verifyPassword } = require("../../src/features/auth/passwords");
const { createDatabaseTestApp, clearDatabaseTestRateLimits } = require("../helpers/testApp");
const createApp = options => createDatabaseTestApp(prisma, options);
const { loginUser } = require("../../src/features/auth/loginUser");
const {
  createSession, getSessionUser, revokeSession, SESSION_TTL_MS, SESSION_IDLE_MS,
} = require("../../src/features/auth/sessions");

assert.equal(process.env.NODE_ENV, "test");
assertTestDatabase(process.env.DATABASE_URL);
const prisma = require("../../src/config/prisma");
const rollback = new Error("Intentional test transaction rollback");

after(async () => { await clearDatabaseTestRateLimits(prisma); await prisma.$disconnect(); });
beforeEach(async () => clearDatabaseTestRateLimits(prisma));

async function withRollback(operation, timeout = 10000) {
  await assert.rejects(
    prisma.$transaction(async (tx) => {
      await operation(tx);
      throw rollback;
    }, { timeout }),
    (error) => error === rollback,
  );
}

test("User can be stored/read with separate access and verification states; test writes roll back", async () => {
  const email = `integration-${randomUUID()}@example.test`;
  const passwordHash = await hashDemoPassword("FictionalIntegration2026!");
  await withRollback(async (tx) => {
    const user = await tx.user.create({
      data: { firstName: "Test", lastName: "Student", email, passwordHash, role: "STUDENT" },
      select: { id: true, accountStatus: true, verificationStatus: true },
    });
    assert.equal(user.accountStatus, "ACTIVE");
    assert.equal(user.verificationStatus, "PENDING");
    await tx.user.update({ where: { id: user.id }, data: { accountStatus: "SUSPENDED" } });
    const saved = await tx.user.findUnique({
      where: { id: user.id },
      select: { accountStatus: true, verificationStatus: true },
    });
    assert.equal(saved.accountStatus, "SUSPENDED");
    assert.equal(saved.verificationStatus, "PENDING");
  });
  assert.equal(await prisma.user.count({ where: { email } }), 0);
});

test("database rejects duplicate email and rolls back the whole test transaction", async () => {
  const email = `duplicate-${randomUUID()}@example.test`;
  const passwordHash = await hashDemoPassword("FictionalIntegration2026!");
  await assert.rejects(
    prisma.$transaction(async (tx) => {
      const data = { firstName: "Test", lastName: "Client", email, passwordHash, role: "CLIENT" };
      await tx.user.create({ data, select: { id: true } });
      await tx.user.create({ data, select: { id: true } });
    }),
    (error) => error.code === "P2002",
  );
  assert.equal(await prisma.user.count({ where: { email } }), 0);
});

const registration = (email, role = "client") => ({
  firstName: "  Demo  ", lastName: "  Account  ", email,
  password: "FictionalRegistration123!", confirmPassword: "FictionalRegistration123!",
  role, country: "Egypt", acceptTerms: true,
});

test("registration persists safe student/client defaults and hashes; all writes roll back", async () => {
  const emails = [];
  await withRollback(async (tx) => {
    for (const role of ["student", "client"]) {
      const email = `registration-${randomUUID()}@${role === "student" ? "miuegypt.edu.eg" : "example.test"}`;
      emails.push(email);
      const input = registration(`  ${email.toUpperCase()}  `, role);
      const before = Date.now();
      const result = await registerUser(input, tx);
      assert.equal(result.ok, true);
      assert.deepEqual(Object.keys(result).sort(), ["ok", "user"]);
      assert.deepEqual(Object.keys(result.user).sort(), [
        "id", "firstName", "lastName", "displayName", "email", "role",
        "accountStatus", "verificationStatus", "country", "emailSubscription", "committee",
      ].sort());
      assert.equal(result.user.committee, null);
      assert.equal(result.user.displayName, "Demo Account");
      assert.equal(result.user.role, role.toUpperCase());
      assert.equal(result.user.email, email);
      const saved = await tx.user.findUnique({ where: { id: result.user.id } });
      assert.equal(saved.accountStatus, "ACTIVE");
      assert.equal(saved.verificationStatus, "PENDING");
      assert.equal(saved.emailSubscription, false);
      assert.equal(saved.country, "Egypt");
      assert.ok(saved.termsAcceptedAt.getTime() >= before);
      assert.ok(saved.termsAcceptedAt.getTime() <= Date.now());
      assert.notEqual(saved.passwordHash, input.password);
      assert.equal(await verifyPassword(input.password, saved.passwordHash), true);
      assert.ok(!JSON.stringify(result).includes(input.password));
      assert.ok(!JSON.stringify(result).includes(saved.passwordHash));

      const duplicate = await registerUser({ ...input, firstName: "Overwrite" }, tx);
      assert.equal(duplicate.ok, false);
      assert.ok(duplicate.errors.email);
      assert.deepEqual(await tx.user.findUnique({ where: { id: saved.id } }), saved);
      assert.equal(await tx.user.count({ where: { email } }), 1);
    }
  });
  assert.equal(await prisma.user.count({ where: { email: { in: emails } } }), 0);
});

test("registration handles the real unique constraint when a duplicate lookup misses", async () => {
  const email = `registration-race-${randomUUID()}@example.test`;
  await withRollback(async (tx) => {
    assert.equal((await registerUser(registration(email), tx)).ok, true);
    // Simulate the lookup occurring before another request's successful insert.
    const missedLookup = { user: {
      findUnique: async () => null,
      create: (query) => tx.user.create(query),
    } };
    const result = await registerUser(registration(email), missedLookup);
    assert.equal(result.ok, false);
    assert.ok(result.errors.email);
    assert.ok(!Object.hasOwn(result, "user"));
  });
  assert.equal(await prisma.user.count({ where: { email } }), 0);
});

test("Register HTTP persists a real account and returns duplicate errors; writes roll back", async () => {
  const email = `http-registration-${randomUUID()}@example.test`;
  await withRollback(async (tx) => {
    const server = createApp({ getPrisma: () => tx }).listen(0, "127.0.0.1");
    try {
      await once(server, "listening");
      const url = `http://127.0.0.1:${server.address().port}/api/v1/auth/register`;
      const post = (values) => fetch(url, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      const response = await post(registration(email));
      assert.equal(response.status, 201);
      const body = await response.json();
      assert.equal(body.user.email, email);
      const saved = await tx.user.findUnique({ where: { id: body.user.id } });
      assert.equal(saved.email, email);
      assert.equal(await verifyPassword(registration(email).password, saved.passwordHash), true);
      assert.equal(body.user.passwordHash, undefined);
      assert.equal(body.user.password, undefined);
      const duplicate = await post(registration(`  ${email.toUpperCase()}  `));
      assert.equal(duplicate.status, 409);
      assert.equal((await duplicate.json()).code, "EMAIL_IN_USE");
      assert.equal(await tx.user.count({ where: { email } }), 1);
    } finally {
      await new Promise((resolve, reject) =>
        server.close((error) => error ? reject(error) : resolve()));
    }
  });
  assert.equal(await prisma.user.count({ where: { email } }), 0);
});

test("login checks a persisted credential and denies suspension without modifying the account", async () => {
  const email = `login-${randomUUID()}@example.test`;
  await withRollback(async (tx) => {
    const input = registration(email);
    const created = await registerUser(input, tx);
    assert.equal(created.ok, true);
    const original = await tx.user.findUnique({ where: { email } });
    const result = await loginUser({ email: ` ${email.toUpperCase()} `, password: input.password }, tx);
    assert.equal(result.ok, true);
    assert.equal(result.user.id, created.user.id);
    assert.equal(result.user.verificationStatus, "PENDING");
    assert.equal(result.user.passwordHash, undefined);
    assert.deepEqual(await tx.user.findUnique({ where: { email } }), original);

    await tx.user.update({ where: { email }, data: { accountStatus: "SUSPENDED" } });
    const suspended = await loginUser({ email, password: input.password }, tx);
    assert.equal(suspended.ok, false);
    assert.equal(suspended.code, "INVALID_CREDENTIALS");
    assert.equal(suspended.user, undefined);
  });
  assert.equal(await prisma.user.count({ where: { email } }), 0);
});

test("database sessions persist only token hashes, expire and revoke independently; writes roll back", async () => {
  const email = `sessions-${randomUUID()}@example.test`;
  let userId;
  await withRollback(async (tx) => {
    const created = await registerUser(registration(email), tx);
    userId = created.user.id;
    const first = await createSession(userId, tx);
    const second = await createSession(userId, tx);
    assert.notEqual(first.token, second.token);
    const hash = value => createHash("sha256").update(value).digest("hex");
    const stored = await tx.session.findMany({ where: { userId } });
    assert.equal(stored.length, 2);
    assert.ok(stored.some(record => record.tokenHash === hash(first.token)));
    assert.ok(!JSON.stringify(stored).includes(first.token));
    const firstRecord = stored.find(record => record.tokenHash === hash(first.token));
    assert.equal(firstRecord.expiresAt.getTime() - firstRecord.lastSeenAt.getTime(), SESSION_TTL_MS);

    const resolved = await getSessionUser(first.token, tx);
    assert.equal(resolved.id, userId);
    assert.equal(resolved.verificationStatus, "PENDING");
    assert.equal(resolved.passwordHash, undefined);
    assert.equal(resolved.tokenHash, undefined);
    assert.equal(await getSessionUser("00".repeat(32), tx), null);

    await tx.session.update({
      where: { tokenHash: hash(first.token) }, data: { expiresAt: new Date(0) },
    });
    assert.equal(await getSessionUser(first.token, tx), null);
    assert.equal((await getSessionUser(second.token, tx)).id, userId);
    assert.equal(await revokeSession(second.token, tx), true);
    assert.equal(await revokeSession(second.token, tx), false);
    assert.equal(await getSessionUser(second.token, tx), null);
  });
  assert.equal(await prisma.session.count({ where: { userId } }), 0);
  assert.equal(await prisma.user.count({ where: { email } }), 0);
});

test("idle and suspended sessions cannot resolve or refresh, and inactive users cannot get new sessions", async () => {
  const email = `idle-session-${randomUUID()}@example.test`;
  await withRollback(async (tx) => {
    const created = await registerUser(registration(email), tx);
    const session = await createSession(created.user.id, tx);
    const hash = createHash("sha256").update(session.token).digest("hex");
    const idle = new Date(Date.now() - SESSION_IDLE_MS - 1000);
    await tx.session.update({ where: { tokenHash: hash }, data: { lastSeenAt: idle } });
    assert.equal(await getSessionUser(session.token, tx), null);
    assert.equal((await tx.session.findUnique({ where: { tokenHash: hash } })).lastSeenAt.getTime(), idle.getTime());

    await tx.session.update({ where: { tokenHash: hash }, data: { lastSeenAt: new Date() } });
    await tx.user.update({ where: { id: created.user.id }, data: { accountStatus: "SUSPENDED" } });
    assert.equal(await getSessionUser(session.token, tx), null);
    assert.equal(await createSession(created.user.id, tx), null);
    assert.equal(await tx.session.count({ where: { userId: created.user.id } }), 1);
  });
  assert.equal(await prisma.user.count({ where: { email } }), 0);
});

test("Login HTTP issues persisted cookie sessions, rotates them and denies invalid credentials; writes roll back", async () => {
  const email = `login-http-${randomUUID()}@example.test`;
  let userId;
  await withRollback(async (tx) => {
    const input = registration(email);
    const account = await registerUser(input, tx);
    userId = account.user.id;
    // Map the route's transaction into the outer test transaction for rollback.
    const database = { user: tx.user, session: tx.session, $queryRaw: tx.$queryRaw.bind(tx), $transaction: work => work(tx) };
    const server = createApp({ getPrisma: () => database }).listen(0, "127.0.0.1");
    try {
      await once(server, "listening");
      const url = `http://127.0.0.1:${server.address().port}/api/v1/auth/login`;
      const post = (password, cookie) => fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: "http://localhost:5173",
          ...(cookie ? { Cookie: cookie } : {}) },
        body: JSON.stringify({ email: ` ${email.toUpperCase()} `, password }),
      });
      const first = await post(input.password);
      assert.equal(first.status, 200);
      const firstBody = await first.json();
      assert.equal(firstBody.user.id, userId);
      const firstCookie = first.headers.get("set-cookie").split(";")[0];
      const firstToken = firstCookie.split("=")[1];
      assert.equal((await getSessionUser(firstToken, tx)).id, userId);
      assert.ok(!JSON.stringify(firstBody).includes(firstToken));

      const second = await post(input.password, firstCookie);
      assert.equal(second.status, 200);
      await second.json();
      const secondCookie = second.headers.get("set-cookie").split(";")[0];
      const secondToken = secondCookie.split("=")[1];
      assert.notEqual(firstToken, secondToken);
      assert.equal(await getSessionUser(firstToken, tx), null);
      assert.equal((await getSessionUser(secondToken, tx)).id, userId);

      const wrong = await post("WrongPassword123!", secondCookie);
      assert.equal(wrong.status, 401);
      assert.equal((await wrong.json()).code, "INVALID_CREDENTIALS");
      assert.equal(await getSessionUser(secondToken, tx), null);
      assert.match(wrong.headers.get("set-cookie"), /^miu_session=;/);
      assert.equal(await tx.session.count({ where: { userId } }), 2);

      await tx.user.update({ where: { id: userId }, data: { accountStatus: "SUSPENDED" } });
      const blocked = await post(input.password);
      assert.equal(blocked.status, 401);
      await blocked.json();
      assert.equal(await tx.session.count({ where: { userId } }), 2);
    } finally {
      await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    }
  }, 15000);
  assert.equal(await prisma.session.count({ where: { userId } }), 0);
  assert.equal(await prisma.user.count({ where: { email } }), 0);
});

test("account and session tables have row security enabled and no direct-client policies", async () => {
  const rows = await prisma.$queryRawUnsafe(
    "SELECT c.relname, c.relrowsecurity FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname=$1 AND c.relname=ANY($2::text[]) ORDER BY c.relname",
    "public", ["Session", "User"],
  );
  assert.deepEqual(rows, [
    { relname: "Session", relrowsecurity: true },
    { relname: "User", relrowsecurity: true },
  ]);
  const policies = await prisma.$queryRawUnsafe(
    "SELECT tablename FROM pg_policies WHERE schemaname=$1 AND tablename=ANY($2::text[])",
    "public", ["Session", "User"],
  );
  assert.equal(policies.length, 0);
  const browserGrants = await prisma.$queryRawUnsafe(
    "SELECT grantee, privilege_type FROM information_schema.table_privileges WHERE table_schema=$1 AND table_name=ANY($2::text[]) AND grantee=ANY($3::text[])",
    "public", ["Session", "User"], ["PUBLIC", "anon", "authenticated"],
  );
  assert.equal(browserGrants.length, 0);
});

test("Login, users/me and Logout use real cookie sessions and preserve other sessions; writes roll back", async () => {
  const email = `session-journey-${randomUUID()}@example.test`;
  let userId;
  await withRollback(async (tx) => {
    const input = registration(email);
    const account = await registerUser(input, tx);
    userId = account.user.id;
    const database = { user: tx.user, session: tx.session, $queryRaw: tx.$queryRaw.bind(tx), $transaction: work => work(tx) };
    const server = createApp({ getPrisma: () => database }).listen(0, "127.0.0.1");
    try {
      await once(server, "listening");
      const base = `http://127.0.0.1:${server.address().port}/api/v1`;
      const post = (path, body, cookie) => fetch(`${base}${path}`, {
        method: "POST", headers: { "Content-Type": "application/json",
          Origin: "http://localhost:5173", ...(cookie ? { Cookie: cookie } : {}) },
        body: JSON.stringify(body),
      });
      const me = cookie => fetch(`${base}/users/me?userId=not-the-owner`, {
        headers: cookie ? { Cookie: cookie } : {},
      });

      const anonymous = await me();
      assert.equal(anonymous.status, 401);
      await anonymous.json();
      const cookies = [];
      // No existing cookie on either login: model two independent browser sessions.
      for (let i = 0; i < 2; i++) {
        const login = await post("/auth/login", { email, password: input.password });
        assert.equal(login.status, 200);
        await login.json();
        cookies.push(login.headers.get("set-cookie").split(";")[0]);
      }
      const current = await me(cookies[0]);
      assert.equal(current.status, 200);
      const currentBody = await current.json();
      assert.equal(currentBody.user.id, userId);
      assert.equal(currentBody.user.email, email);
      assert.equal(currentBody.user.passwordHash, undefined);

      for (let i = 0; i < 2; i++) {
        const loggedOut = await post("/auth/logout", {}, cookies[0]);
        assert.equal(loggedOut.status, 200);
        assert.deepEqual(await loggedOut.json(), { ok: true });
        assert.match(loggedOut.headers.get("set-cookie"), /^miu_session=;/);
      }
      const denied = await me(cookies[0]);
      assert.equal(denied.status, 401);
      await denied.json();
      const otherSession = await me(cookies[1]);
      assert.equal(otherSession.status, 200);
      assert.equal((await otherSession.json()).user.id, userId);
      assert.equal(await tx.session.count({ where: { userId, revokedAt: null } }), 1);

      await tx.user.update({ where: { id: userId }, data: { accountStatus: "SUSPENDED" } });
      const suspended = await me(cookies[1]);
      assert.equal(suspended.status, 401);
      assert.equal((await suspended.json()).code, "UNAUTHENTICATED");
    } finally {
      await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    }
  }, 15000);
  assert.equal(await prisma.user.count({ where: { email } }), 0);
  assert.equal(await prisma.session.count({ where: { userId } }), 0);
});

test("frontend auth client/controller sign in, restore and sign out through real HTTP/PostgreSQL", async () => {
  const { createAuthApi } = await import("../../../frontend/src/features/auth/authApi.js");
  const { createServerSession } = await import("../../../frontend/src/features/auth/serverSession.js");
  const email = `frontend-auth-${randomUUID()}@example.test`;
  let userId;
  await withRollback(async tx => {
    const input = registration(email);
    const account = await registerUser(input, tx);
    userId = account.user.id;
    const database = { user: tx.user, session: tx.session, $queryRaw: tx.$queryRaw.bind(tx), $transaction: work => work(tx) };
    const server = createApp({ getPrisma: () => database }).listen(0, "127.0.0.1");
    try {
      await once(server, "listening");
      const base = `http://127.0.0.1:${server.address().port}`;
      let cookie;
      // Node-only test harness models the browser cookie jar; app JavaScript never reads Set-Cookie.
      const api = createAuthApi({ fetchImpl: async (path, options) => {
        const response = await fetch(`${base}${path}`, { ...options,
          headers: { ...options.headers, Origin: "http://localhost:5173", ...(cookie ? { Cookie: cookie } : {}) },
        });
        const setCookie = response.headers.get("set-cookie");
        if (setCookie) {
          const pair = setCookie.split(";")[0];
          cookie = pair.split("=")[1] ? pair : undefined;
        }
        return response;
      } });
      const controller = createServerSession({ api });
      await controller.restore();
      assert.equal(controller.getSnapshot().session.status, "anonymous");
      const result = await controller.login({ email: ` ${email.toUpperCase()} `, password: input.password });
      assert.equal(result.ok, true);
      assert.equal(controller.getSnapshot().session.user.id, userId);
      assert.equal(controller.getSnapshot().session.user.role, "client");
      assert.equal(controller.getSnapshot().accountInformation.email, email);
      const token = cookie.split("=")[1];
      assert.ok(!JSON.stringify(controller.getSnapshot()).includes(token));
      assert.ok(!JSON.stringify(controller.getSnapshot()).includes(input.password));
      const refreshed = createServerSession({ api });
      await refreshed.restore();
      assert.equal(refreshed.getSnapshot().session.user.id, userId);
      await refreshed.logout();
      assert.equal(cookie, undefined);
      await controller.restore();
      assert.equal(controller.getSnapshot().session.status, "expired");
      assert.equal(await tx.session.count({ where: { userId, revokedAt: null } }), 0);
    } finally {
      await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    }
  }, 15000);
  assert.equal(await prisma.user.count({ where: { email } }), 0);
  assert.equal(await prisma.session.count({ where: { userId } }), 0);
});
