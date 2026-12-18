const { loadEmailLogo } = require("../../emails/emailBrand");
const { renderPasswordResetEmail } = require("../../emails/templates/passwordResetEmail");

function createRecoveryMailer({ env = process.env, fetchImpl = fetch } = {}) {
  let origin;
  try {
    const url = new URL(env.APP_ORIGIN);
    if (url.username || url.password || url.pathname !== "/" || url.search || url.hash ||
        (url.protocol !== "https:" && !(env.NODE_ENV !== "production" &&
          url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname)))) throw new Error();
    origin = url.origin;
  } catch { return null; }
  if (!env.RESEND_API_KEY || !env.MAIL_FROM || /[\r\n]/.test(env.MAIL_FROM)) return null;
  const logo = loadEmailLogo(env.EMAIL_LOGO_PATH);
  return {
    async send({ email, token, firstName }) {
      if (typeof token !== "string" || !/^[a-f0-9]{64}$/.test(token)) throw new TypeError("Invalid reset token.");
      // Fragment is not sent in HTTP requests/referrers; the reset page removes it on load.
      const link = `${origin}/reset-password#token=${token}`;
      const content = renderPasswordResetEmail({ firstName, resetUrl: link, logoContentId: logo?.content_id });
      const response = await fetchImpl("https://api.resend.com/emails", {
        method: "POST", redirect: "error", signal: AbortSignal.timeout(10000),
        headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from: env.MAIL_FROM, to: [email], ...content,
          ...(logo ? { attachments: [logo] } : {}) }),
      });
      if (!response.ok) throw new Error("Email delivery unavailable.");
    },
  };
}
module.exports = { createRecoveryMailer };
