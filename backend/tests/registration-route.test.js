const assert = require("node:assert/strict");
const { once } = require("node:events");
const { test } = require("node:test");
const { createApp } = require("./helpers/testApp");
const { verifyPassword } = require("../src/features/auth/passwords");

const valid = (role = "client") => ({
  firstName: "Demo", lastName: "Account",
  email: role === "student" ? "demo@miuegypt.edu.eg" : "demo@example.test",
  password: "FictionalRoute123!", confirmPassword: "FictionalRoute123!",
  role, country: "Egypt", acceptTerms: true,
});

async function withServer(getPrisma, run) {
  const server = createApp({ getPrisma }).listen(0, "127.0.0.1");
  try {
    await once(server, "listening");
    const url = `http://127.0.0.1:${server.address().port}/api/v1/auth/register`;
    await run((body, headers = { "Content-Type": "application/json" }) =>
      fetch(url, { method: "POST", headers, body }));
  } finally {
    await new Promise((resolve, reject) =>
      server.close((error) => error ? reject(error) : resolve()));
  }
}

test("Register HTTP creates Student/Client accounts with 201, safe fields and no session", async () => {
  for (const role of ["student", "client"]) {
    let saved;
    const user = {
      async findUnique() { return null; },
      async create({ data, select }) {
        saved = data;
        assert.equal(select.passwordHash, undefined);
        return Object.fromEntries(Object.keys(select).map((key) =>
          [key, key === "id" ? "fictional-id" : data[key]]));
      },
    };
    await withServer(() => ({ user }), async (post) => {
      const response = await post(JSON.stringify(valid(role)));
      assert.equal(response.status, 201);
      assert.equal(response.headers.get("cache-control"), "no-store");
      assert.equal(response.headers.get("set-cookie"), null);
      assert.match(response.headers.get("content-type"), /application\/json/);
      const body = await response.json();
      assert.equal(body.ok, true);
      assert.equal(body.user.role, role.toUpperCase());
      assert.equal(body.user.verificationStatus, "PENDING");
      assert.equal(body.user.displayName, "Demo Account");
      assert.equal(body.user.password, undefined);
      assert.equal(body.user.passwordHash, undefined);
      assert.equal(body.token, undefined);
      assert.equal(await verifyPassword(valid(role).password, saved.passwordHash), true);
    });
  }
});

test("Register HTTP rejects invalid data and privileged roles before accessing account storage", async () => {
  for (const values of [
    {}, [], { ...valid(), role: "admin" },
    { ...valid(), verificationStatus: "APPROVED" },
    { ...valid("student"), email: "demo@example.test" },
    { ...valid(), acceptTerms: false },
  ]) {
    await withServer(() => assert.fail("Invalid data must not access account storage"), async post => {
      const response = await post(JSON.stringify(values));
      assert.equal(response.status, 400);
      const body = await response.json();
      assert.equal(body.ok, false);
      assert.ok(body.errors);
      assert.ok(!JSON.stringify(body).includes(valid().password));
    });
  }
});

test("Register HTTP returns 409 for an existing email and a raced unique conflict", async () => {
  for (const existing of [true, false]) {
    await withServer(() => ({ user: {
      findUnique: async () => existing ? { id: "existing" } : null,
      create: async () => { throw Object.assign(new Error("private database detail"), { code: "P2002" }); },
    } }), async (post) => {
      const response = await post(JSON.stringify(valid()));
      assert.equal(response.status, 409);
      const body = await response.json();
      assert.equal(body.code, "EMAIL_IN_USE");
      assert.ok(body.errors.email);
      assert.ok(!JSON.stringify(body).includes("private database detail"));
    });
  }
});

test("Register HTTP sanitizes unexpected operational errors", async () => {
  await withServer(() => { throw new Error("private password, URL and stack"); }, async (post) => {
    const response = await post(JSON.stringify(valid()));
    assert.equal(response.status, 500);
    assert.deepEqual(await response.json(), {
      ok: false, errors: { form: "Unable to complete the request. Try again later." },
    });
  });
});

test("Register HTTP rejects malformed JSON, oversized bodies and non-JSON content safely", async () => {
  await withServer(() => assert.fail("Parser errors must not initialize Prisma"), async (post) => {
    for (const [payload, headers, status] of [
      ["", { "Content-Type": "application/json" }, 400],
      ['{"password":"private-value",', { "Content-Type": "application/json" }, 400],
      [JSON.stringify({ text: "x".repeat(17000) }), { "Content-Type": "application/json" }, 413],
      [JSON.stringify(valid()), { "Content-Type": "text/plain" }, 415],
      [JSON.stringify(valid()), { "Content-Type": "application/json; charset=latin1" }, 415],
      [JSON.stringify(valid()), { "Content-Type": "application/json", "Content-Encoding": "gzip" }, 415],
    ]) {
      const response = await post(payload, headers);
      assert.equal(response.status, status);
      const body = await response.json();
      assert.equal(body.ok, false);
      assert.ok(!JSON.stringify(body).includes("private-value"));
    }
  });
});
