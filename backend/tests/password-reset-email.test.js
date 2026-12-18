const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { renderPasswordResetEmail } = require("../src/emails/templates/passwordResetEmail");
const { EMAIL_BRAND, DEFAULT_LOGO_PATH, LOGO_CONTENT_ID, loadEmailLogo } = require("../src/emails/emailBrand");
const { createRecoveryMailer } = require("../src/features/auth/recoveryMailer");
const { RESET_TTL_MS } = require("../src/features/auth/recoveryPolicy");
const token = "ab".repeat(32);
const resetUrl = `https://app.example.test/reset-password#token=${token}`;

test("email brand colors match the existing website palette", () => {
  const path = require("node:path");
  const primary = readFileSync(path.resolve(__dirname, "../../frontend/src/styles/brand-palette.css"), "utf8");
  const semantic = readFileSync(path.resolve(__dirname, "../../frontend/src/theme/theme.css"), "utf8");
  assert.ok(primary.includes(`--brand-red: ${EMAIL_BRAND.colors.primary};`));
  for (const key of ["canvas", "surface", "text", "divider"]) assert.ok(semantic.includes(EMAIL_BRAND.colors[key]));
});

test("branded email renders a personalized, responsive HTML body and a usable plain-text fallback", () => {
  const { subject, html, text } = renderPasswordResetEmail({ firstName: "Mariam", resetUrl, logoContentId: LOGO_CONTENT_ID });
  assert.equal(subject, "Reset your MIU Freelance password");
  assert.match(html, /Hi Mariam,/);
  assert.match(html, /Reset My Password/);
  assert.ok(html.includes(`href="${resetUrl}"`));
  assert.ok(text.includes(resetUrl));
  assert.match(html, /15 minutes/);
  assert.match(text, /expires after 15 minutes/);
  assert.equal(RESET_TTL_MS / 60000, 15);
  assert.match(html, /safely ignore this email/);
  assert.match(text, /Your password will stay unchanged/);
  assert.match(html, /role="presentation"/);
  assert.match(html, /max-width:600px/);
  assert.match(html, /@media only screen/);
  assert.ok(html.includes(EMAIL_BRAND.colors.primary));
  assert.match(html, /src="cid:miu-freelance-logo"/);
  assert.doesNotMatch(html, /<script|<form|<iframe|https:\/\/fonts\./i);
  assert.doesNotMatch(text, /<table|<style|<html/);
});

test("personalization is escaped, has a generic fallback, and never renders caller password/hash fields", () => {
  const { html, text } = renderPasswordResetEmail({ firstName: '<img src=x onerror="alert(1)"> & O\'Neil', resetUrl,
    password: "never-render-this-password", tokenHash: "never-render-this-hash" });
  assert.match(html, /&lt;img src=x onerror=&quot;alert\(1\)&quot;&gt; &amp; O&#39;Neil/);
  assert.doesNotMatch(html, /<img src=x|never-render-this/);
  assert.doesNotMatch(text, /never-render-this/);
  assert.match(renderPasswordResetEmail({ resetUrl }).html, /Hi there,/);
  assert.match(renderPasswordResetEmail({ firstName: "  \n\t  ", resetUrl }).text, /Hi there,/);
  assert.doesNotMatch(renderPasswordResetEmail({ resetUrl }).html, /cid:/);
});

test("template refuses unsafe or malformed reset URLs and unsafe inline image identifiers", () => {
  for (const url of ["javascript:alert(1)", "not a url", `https://app.example.test/evil#token=${token}`,
    `https://user:pass@app.example.test/reset-password#token=${token}`, `${resetUrl}&extra=bad`,
    `https://app.example.test/reset-password?token=${token}`])
    assert.throws(() => renderPasswordResetEmail({ resetUrl: url }), /Invalid password reset URL/);
  assert.throws(() => renderPasswordResetEmail({ resetUrl, logoContentId: 'bad" onerror="x' }), /Invalid email logo/);
});

test("logo attachment reuses the existing PNG byte for byte and falls back to text when unavailable", () => {
  const logo = loadEmailLogo();
  assert.equal(logo.content_id, LOGO_CONTENT_ID);
  assert.equal(logo.content_type, "image/png");
  assert.deepEqual(Buffer.from(logo.content, "base64"), readFileSync(DEFAULT_LOGO_PATH));
  assert.equal(loadEmailLogo(__filename), null);
  assert.equal(loadEmailLogo(`${__filename}.missing`), null);
});

test("Resend receives HTML, text and inline branding with the exact backend-generated secure URL", async () => {
  let payload;
  const env = { APP_ORIGIN: "https://app.example.test", RESEND_API_KEY: "never-render-this-key", MAIL_FROM: "demo@example.test" };
  const mailer = createRecoveryMailer({ env, fetchImpl: async (url, options) => {
    assert.equal(url, "https://api.resend.com/emails");
    assert.equal(options.headers.Authorization, `Bearer ${env.RESEND_API_KEY}`);
    payload = JSON.parse(options.body);
    return { ok: true };
  } });
  await mailer.send({ email: "demo@example.test", token, firstName: "Demo" });
  assert.match(payload.html, /Hi Demo,/);
  assert.ok(payload.html.includes(`href="${resetUrl}"`));
  assert.ok(payload.text.includes(resetUrl));
  assert.deepEqual(payload.to, ["demo@example.test"]);
  assert.equal(payload.attachments[0].content_id, LOGO_CONTENT_ID);
  assert.ok(!JSON.stringify(payload).includes(env.RESEND_API_KEY));
  assert.doesNotMatch(payload.html, /https?:\/\/[^\s"]+\.png/);
});

test("transport keeps working without a packaged logo and rejects invalid tokens before sending", async () => {
  let sent = 0;
  const mailer = createRecoveryMailer({ env: { APP_ORIGIN: "https://app.example.test", RESEND_API_KEY: "fictional",
    MAIL_FROM: "demo@example.test", EMAIL_LOGO_PATH: `${__filename}.missing` },
    fetchImpl: async (url, options) => {
      sent++;
      const payload = JSON.parse(options.body);
      assert.equal(payload.attachments, undefined);
      assert.doesNotMatch(payload.html, /<img/);
      assert.match(payload.html, /MIU Freelance/);
      return { ok: true };
    },
  });
  await assert.rejects(mailer.send({ email: "demo@example.test", token: 'bad" token' }), /Invalid reset token/);
  assert.equal(sent, 0);
  await mailer.send({ email: "demo@example.test", token });
  assert.equal(sent, 1);
});
