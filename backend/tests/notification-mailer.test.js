const { test } = require("node:test");
const assert = require("node:assert/strict");
const {
  createNotificationMailer,
} = require("../src/modules/communication/deliveryWorker");
test("notification email uses a fixed private-event payload and stable Resend retry key", async () => {
  const calls = [];
  const mailer = createNotificationMailer({
    env: {
      APP_ORIGIN: "https://example.test",
      RESEND_API_KEY: "fictional-key",
      MAIL_FROM: "MIU <test@example.test>",
    },
    fetchImpl: async (url, options) => {
      calls.push({ url, options });
      return { ok: true, json: async () => ({ id: "fictional-provider-id" }) };
    },
  });
  const job = {
    id: "fictional-job",
    kind: "MESSAGE_RECEIVED",
    orderId: "fictional-order",
    messageBody: "must not leave the app",
  };
  job.payload = mailer.payload(job, "fictional@example.test");
  await mailer.send(job);
  await mailer.send(job);
  assert.equal(calls[0].url, "https://api.resend.com/emails");
  assert.equal(
    calls[0].options.headers["Idempotency-Key"],
    calls[1].options.headers["Idempotency-Key"],
  );
  assert.equal(calls[0].options.body, calls[1].options.body);
  assert.ok(!calls[0].options.body.includes(job.messageBody));
  assert.ok(
    job.payload.text.includes("https://example.test/orders/fictional-order"),
  );
  assert.equal(
    createNotificationMailer({
      env: {
        APP_ORIGIN: "https://example.test/untrusted",
        RESEND_API_KEY: "fake",
        MAIL_FROM: "fake",
      },
    }),
    null,
  );
});
