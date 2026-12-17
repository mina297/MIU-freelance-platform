import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer as createHttpServer } from "node:http";
import { createServer as createViteServer } from "vite";
import { registerAccount } from "../features/auth/registrationApi.js";

const valid = (changes = {}) => ({
  firstName: " Demo ",
  lastName: " Client ",
  email: " DEMO@EXAMPLE.TEST ",
  role: "client",
  country: "Egypt",
  acceptTerms: true,
  password: " Fictional123! ",
  confirmPassword: " Fictional123! ",
  ...changes,
});
const responseUser = (changes = {}) => ({
  id: "00000000-0000-4000-8000-000000000099",
  email: "demo@example.test",
  role: "CLIENT",
  accountStatus: "ACTIVE",
  verificationStatus: "PENDING",
  ...changes,
});
const json = (body, status = 201) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

test("registration client normalizes safe fields and never treats registration as a session", async () => {
  let sent;
  const result = await registerAccount(
    valid({ verificationStatus: "APPROVED", token: "must not send" }),
    {
      fetchImpl: async (url, options) => {
        assert.equal(url, "/api/v1/auth/register");
        assert.equal(options.method, "POST");
        assert.equal(options.credentials, "same-origin");
        sent = JSON.parse(options.body);
        return json({
          ok: true,
          user: responseUser({ passwordHash: "must not retain" }),
          token: "must not retain",
        });
      },
    },
  );
  assert.equal(sent.email, "demo@example.test");
  assert.equal(sent.firstName, "Demo");
  assert.equal(sent.lastName, "Client");
  assert.equal(sent.password, valid().password);
  assert.equal(sent.verificationStatus, undefined);
  assert.equal(sent.token, undefined);
  assert.deepEqual(result, {
    ok: true,
    requiresSignIn: true,
    user: { id: responseUser().id, email: "demo@example.test" },
  });
  assert.ok(!JSON.stringify(result).includes("must not retain"));
});

test("registration validates email, roles, consent, country and bounds without making a request", async () => {
  for (const input of [
    null,
    {},
    valid({ role: "admin" }),
    valid({ acceptTerms: false }),
    valid({ role: "student" }),
    valid({ country: "Unknown" }),
    valid({ firstName: "a".repeat(101) }),
    valid({ email: `${"a".repeat(250)}@example.test` }),
    valid({ password: "a1".repeat(65), confirmPassword: "a1".repeat(65) }),
    valid({ emailSubscription: "false" }),
  ]) {
    assert.equal(
      (
        await registerAccount(input, {
          fetchImpl: () => assert.fail("Invalid data must not be sent"),
        })
      ).ok,
      false,
    );
  }
  const result = await registerAccount(
    valid({ role: "student", email: "DEMO@MIUEGYPT.EDU.EG" }),
    {
      fetchImpl: async () =>
        json({
          ok: true,
          user: responseUser({
            role: "STUDENT",
            email: "demo@miuegypt.edu.eg",
          }),
        }),
    },
  );
  assert.equal(result.ok, true);
});

test("registration maps duplicate/validation errors while hiding operational details", async () => {
  const duplicate = await registerAccount(valid(), {
    fetchImpl: async () => json({ ok: false, code: "EMAIL_IN_USE" }, 409),
  });
  assert.equal(duplicate.errors.email, "This email address is already in use.");
  const invalid = await registerAccount(valid(), {
    fetchImpl: async () =>
      json(
        {
          errors: {
            email: "Enter a valid email address.",
            secret: "private",
            role: {},
          },
        },
        400,
      ),
  });
  assert.deepEqual(invalid.errors, { email: "Enter a valid email address." });
  const outage = await registerAccount(valid(), {
    fetchImpl: async () =>
      json({ errors: { form: "private database URL" } }, 500),
  });
  assert.ok(!JSON.stringify(outage).includes("private"));
});

test("network loss, invalid responses and unexpected success never create a local fallback", async () => {
  const cases = [
    async () => {
      throw new Error("Network unavailable");
    },
    async () => new Response("<html>not JSON</html>"),
    async () => json({ ok: true, user: responseUser({ role: "ADMIN" }) }),
    async () =>
      json({
        ok: true,
        user: responseUser({ email: "someone-else@example.test" }),
      }),
    async () =>
      json({
        ok: true,
        user: responseUser({ verificationStatus: "APPROVED" }),
      }),
  ];
  for (const fetchImpl of cases) {
    const result = await registerAccount(valid(), { fetchImpl });
    assert.equal(result.ok, false);
    assert.equal(result.user, undefined);
    assert.match(result.errors.form, /could not confirm registration/);
  }
});

test("registration aborts a stalled request and reports an unconfirmed outcome without retrying", async () => {
  let calls = 0;
  const result = await registerAccount(valid(), {
    timeoutMs: 10,
    fetchImpl: async (url, { signal }) => {
      calls++;
      await new Promise((resolve, reject) =>
        signal.addEventListener("abort", () => reject(new Error("aborted"))),
      );
    },
  });
  assert.equal(calls, 1);
  assert.match(result.errors.form, /could not confirm registration/);
});

test("Vite forwards the same-origin Register request to the backend without rewriting its path", async () => {
  let received;
  const backend = createHttpServer(async (req, res) => {
    let body = "";
    for await (const chunk of req) body += chunk;
    received = { path: req.url, method: req.method, body: JSON.parse(body) };
    res.writeHead(201, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ ok: true, user: responseUser() }));
  });
  let vite;
  try {
    backend.listen(0, "127.0.0.1");
    await once(backend, "listening");
    const upstream = `http://127.0.0.1:${backend.address().port}`;
    vite = await createViteServer({
      server: {
        host: "127.0.0.1",
        port: 0,
        hmr: false,
        proxy: { "/api": { target: upstream, changeOrigin: true } },
      },
    });
    await vite.listen();
    const base = `http://127.0.0.1:${vite.httpServer.address().port}`;
    const result = await registerAccount(valid(), {
      fetchImpl: (url, options) => fetch(`${base}${url}`, options),
    });
    assert.equal(result.ok, true);
    assert.equal(received.path, "/api/v1/auth/register");
    assert.equal(received.method, "POST");
    assert.equal(received.body.email, "demo@example.test");
  } finally {
    await vite?.close();
    await new Promise((resolve, reject) =>
      backend.close((error) => (error ? reject(error) : resolve())),
    );
  }
});
