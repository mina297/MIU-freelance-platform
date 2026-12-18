import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";
import {
  createAuthSubmission,
  submitButtonDisabled,
} from "../features/auth/authSubmission.js";
import { rateLimitFeedback } from "../features/auth/rateLimitFeedback.js";
import { createAuthApi } from "../features/auth/authApi.js";
import { requestPasswordRecovery } from "../features/auth/securityApi.js";
import { registerAccount } from "../features/auth/registrationApi.js";

test("Reset disables immediately, other buttons wait for 429, duplicate requests are ignored and cooldown expires", async () => {
  let now = 0,
    timer,
    resolve,
    requests = 0;
  const controller = createAuthSubmission({
    now: () => now,
    schedule: (fn) => {
      timer = fn;
      return 1;
    },
    cancel: () => {
      timer = null;
    },
  });
  const unsubscribe = controller.subscribe(() => {});
  const work = () => {
    requests++;
    return new Promise((done) => {
      resolve = done;
    });
  };
  const pending = controller.submit(work, {});
  assert.equal(submitButtonDisabled(controller.getSnapshot(), true), true);
  assert.equal(submitButtonDisabled(controller.getSnapshot(), false), false);
  assert.equal((await controller.submit(work, {})).ignored, true);
  assert.equal(requests, 1);
  resolve({ ok: false, code: "RATE_LIMITED", retryAfterSeconds: 3 });
  await pending;
  assert.equal(controller.getSnapshot().remainingSeconds, 3);
  assert.equal(submitButtonDisabled(controller.getSnapshot(), false), true);
  assert.equal((await controller.submit(work, {})).ignored, true);
  now = 2000;
  timer();
  assert.equal(controller.getSnapshot().remainingSeconds, 1);
  now = 3000;
  timer();
  assert.equal(controller.getSnapshot().remainingSeconds, 0);
  assert.equal(submitButtonDisabled(controller.getSnapshot(), true), false);
  assert.equal(
    (await controller.submit(async () => ({ ok: true }), {})).ok,
    true,
  );
  unsubscribe();
  assert.equal(timer, null);
});

test("network exceptions and malformed action results release processing state without a stuck disabled Reset button", async () => {
  const controller = createAuthSubmission();
  await controller.submit(async () => {
    throw new Error("offline");
  }, {});
  assert.equal(controller.getSnapshot().pending, false);
  assert.ok(controller.getSnapshot().errors.form);
  await controller.submit(async () => undefined, {});
  assert.equal(submitButtonDisabled(controller.getSnapshot(), true), false);
});

test("all authentication API clients read Retry-After without requiring a JSON rate-limit response", async () => {
  const response = () =>
    new Response("rate limited", {
      status: 429,
      headers: { "Retry-After": "45" },
    });
  const login = await createAuthApi({
    fetchImpl: async () => response(),
  }).login({ email: "demo@example.test", password: "Fictional123!" });
  assert.equal(login.retryAfterSeconds, 45);
  const registration = await registerAccount(
    {
      firstName: "Demo",
      lastName: "Client",
      email: "demo@example.test",
      role: "client",
      country: "Egypt",
      acceptTerms: true,
      password: "Fictional123!",
      confirmPassword: "Fictional123!",
    },
    { fetchImpl: async () => response() },
  );
  assert.equal(registration.retryAfterSeconds, 45);
  const original = globalThis.fetch;
  try {
    globalThis.fetch = async () => response();
    assert.equal(
      (await requestPasswordRecovery("demo@example.test")).retryAfterSeconds,
      45,
    );
  } finally {
    globalThis.fetch = original;
  }
  assert.equal(
    rateLimitFeedback(
      new Response("", {
        headers: { "Retry-After": "Thu, 01 Jan 1970 00:01:00 GMT" },
      }),
      0,
    ).retryAfterSeconds,
    60,
  );
});

test("actual AuthForm markup shows per-action loading, only Reset is natively disabled in flight, and every form disables on cooldown", async () => {
  const vite = await createServer({
    server: { middlewareMode: true, hmr: false },
    appType: "custom",
  });
  try {
    const { default: AuthForm } = await vite.ssrLoadModule(
      "/src/features/auth/AuthForm.jsx",
    );
    let resolve;
    const controller = createAuthSubmission();
    const pending = controller.submit(
      () =>
        new Promise((done) => {
          resolve = done;
        }),
      {},
    );
    const render = (disableWhileSubmitting, pendingLabel) =>
      renderToStaticMarkup(
        React.createElement(AuthForm, {
          title: "Authentication",
          submitLabel: "Submit",
          fields: [],
          onSubmit() {},
          pendingLabel,
          disableWhileSubmitting,
          submissionController: controller,
        }),
      );
    const reset = render(true, "Resetting…");
    assert.match(
      reset.match(/<button[^>]*type="submit"[^>]*>/)[0],
      /\sdisabled=/,
    );
    assert.match(reset, /Resetting…/);
    const forgot = render(false, "Sending…");
    assert.doesNotMatch(
      forgot.match(/<button[^>]*type="submit"[^>]*>/)[0],
      /\sdisabled=/,
    );
    assert.match(forgot, /Sending…/);
    resolve({ ok: false, code: "RATE_LIMITED", retryAfterSeconds: 60 });
    await pending;
    const limited = render(false, "Sending…");
    assert.match(
      limited.match(/<button[^>]*type="submit"[^>]*>/)[0],
      /\sdisabled=/,
    );
    assert.match(limited, /Try again in 60 seconds/);
  } finally {
    await vite.close();
  }
});

test("a successful forgot-password request locks the button for the cooldown without a second request", async () => {
  let now = 0,
    requests = 0;
  const controller = createAuthSubmission({
    now: () => now,
    schedule: () => 1,
    cancel: () => {},
    successCooldownSeconds: 60,
  });
  const work = async () => {
    requests++;
    return { ok: true, message: "sent" };
  };
  await controller.submit(work, {});
  assert.equal(controller.getSnapshot().remainingSeconds, 60);
  assert.equal(submitButtonDisabled(controller.getSnapshot(), true), true);
  assert.equal((await controller.submit(work, {})).ignored, true);
  assert.equal(requests, 1);
  now = 60000;
  await controller.submit(work, {});
  assert.equal(requests, 2);
});
