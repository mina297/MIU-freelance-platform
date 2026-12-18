import test from "node:test";
import assert from "node:assert/strict";
import {
  requestPasswordRecovery,
  resetSavedPassword,
} from "../features/auth/securityApi.js";

test("recovery forms reject invalid email, mismatched/weak/oversized passwords and tokens before fetching", async () => {
  const original = globalThis.fetch;
  globalThis.fetch = () =>
    assert.fail("Invalid input must not make an API request");
  try {
    assert.equal((await requestPasswordRecovery("bad")).ok, false);
    assert.equal(
      (await requestPasswordRecovery("a".repeat(255) + "@example.test")).ok,
      false,
    );
    const valid = {
      token: "ab".repeat(32),
      password: "Fictional123!",
      confirmPassword: "Fictional123!",
    };
    for (const patch of [
      { password: "a1" },
      { password: "onlyletters" },
      { password: "a1".repeat(100), confirmPassword: "a1".repeat(100) },
      { confirmPassword: "Different123!" },
      { token: "bad" },
    ])
      assert.equal(
        (await resetSavedPassword({ ...valid, ...patch })).ok,
        false,
      );
  } finally {
    globalThis.fetch = original;
  }
});

test("valid recovery/reset requests normalize only email, preserve passwords and send no identity override", async () => {
  const original = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (path, options) => {
    calls.push({ path, ...options, body: JSON.parse(options.body) });
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  };
  try {
    await requestPasswordRecovery(" Demo@Example.test ");
    const input = {
      token: "ab".repeat(32),
      password: "  Fictional123!  ",
      confirmPassword: "  Fictional123!  ",
      email: "ignored@example.test",
      userId: "ignored",
    };
    await resetSavedPassword(input);
    assert.deepEqual(calls[0].body, { email: "demo@example.test" });
    assert.deepEqual(calls[1].body, {
      token: input.token,
      password: input.password,
      confirmPassword: input.confirmPassword,
    });
    assert.equal(calls[1].credentials, "same-origin");
    assert.ok(!calls[1].path.includes(input.token));
  } finally {
    globalThis.fetch = original;
  }
});
