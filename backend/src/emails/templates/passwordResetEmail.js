const { EMAIL_BRAND } = require("../emailBrand");
const { RESET_TTL_MS } = require("../../features/auth/recoveryPolicy");

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[character]);
}

// Pure content renderer. Transport, credentials and token generation live elsewhere.
function renderPasswordResetEmail({ firstName, resetUrl, logoContentId } = {}) {
  let url;
  try { url = new URL(resetUrl); } catch { throw new TypeError("Invalid password reset URL."); }
  if (!["https:", "http:"].includes(url.protocol) || url.username || url.password ||
      url.pathname !== "/reset-password" || url.search || !/^#token=[a-f0-9]{64}$/.test(url.hash))
    throw new TypeError("Invalid password reset URL.");
  if (logoContentId !== undefined && !/^[a-z0-9-]{1,100}$/.test(logoContentId))
    throw new TypeError("Invalid email logo identifier.");

  const name = typeof firstName === "string" ? firstName.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, 100) : "";
  const greeting = name ? `Hi ${name},` : "Hi there,";
  const brand = EMAIL_BRAND;
  const color = brand.colors;
  const minutes = RESET_TTL_MS / 60000;
  const href = escapeHtml(url.href);
  const logo = logoContentId ? `<img src="cid:${logoContentId}" width="160" height="80" alt="Misr International University" style="display:block;width:160px;height:80px;max-width:100%;border:0;outline:none;text-decoration:none;margin:0 auto 16px;" />` : "";

  return {
    subject: `Reset your ${brand.name} password`,
    text: `${greeting}\n\nWe received a request to reset the password for your ${brand.name} account.\n\nReset My Password:\n${url.href}\n\nThis link expires after ${minutes} minutes and can be used only once. Only the latest reset link works.\n\nIf you did not request a password reset, you can safely ignore this email. Your password will stay unchanged. Do not share this link with anyone.\n\nThe ${brand.name} Team`,
    html: `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="color-scheme" content="light" />
  <title>${escapeHtml(brand.name)} — Reset your password</title>
  <style>
    @media only screen and (max-width:620px) {
      .email-outer { padding:20px 12px !important; }
      .email-content { padding:28px 22px !important; }
      .email-title { font-size:26px !important; line-height:34px !important; }
    }
  </style>
</head>
<body style="margin:0;padding:0;width:100%;background-color:${color.canvas};color:${color.text};font-family:Arial,Helvetica,sans-serif;-webkit-text-size-adjust:100%;">
  <div style="display:none;font-size:1px;line-height:1px;color:${color.canvas};max-height:0;max-width:0;overflow:hidden;mso-hide:all;">Reset your ${escapeHtml(brand.name)} password. Your secure link expires after ${minutes} minutes.</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${color.canvas}" style="width:100%;background-color:${color.canvas};">
    <tr><td align="center" class="email-outer" style="padding:40px 16px;">
      <!--[if mso]><table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${color.surface}" style="width:100%;max-width:600px;background-color:${color.surface};border:1px solid ${color.divider};border-radius:16px;border-collapse:separate;">
        <tr><td style="height:6px;line-height:6px;font-size:0;background-color:${color.primary};border-radius:16px 16px 0 0;">&nbsp;</td></tr>
        <tr><td align="center" style="padding:28px 24px 24px;border-bottom:1px solid ${color.divider};">
          ${logo}
          <p style="margin:0;color:${color.text};font-size:20px;line-height:28px;font-weight:700;">${escapeHtml(brand.name)}</p>
          <p style="margin:6px 0 0;color:${color.primary};font-size:11px;line-height:18px;font-weight:700;letter-spacing:2px;">ACCOUNT SECURITY</p>
        </td></tr>
        <tr><td class="email-content" style="padding:36px 40px 40px;">
          <h1 class="email-title" style="margin:0 0 24px;color:${color.text};font-size:30px;line-height:38px;font-weight:700;">Reset your password</h1>
          <p style="margin:0 0 14px;font-size:16px;line-height:26px;color:${color.text};">${escapeHtml(greeting)}</p>
          <p style="margin:0 0 28px;font-size:16px;line-height:26px;color:${color.secondaryText};">We received a request to reset the password for your ${escapeHtml(brand.name)} account. Use the button below to choose a new password.</p>
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;margin:0 0 20px;">
            <tr><td align="center" bgcolor="${color.primary}" style="background-color:${color.primary};border-radius:8px;mso-padding-alt:17px 24px;">
              <a href="${href}" target="_blank" rel="noopener noreferrer" style="display:block;padding:17px 24px;border:1px solid ${color.primary};border-radius:8px;color:#ffffff;background-color:${color.primary};font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:22px;font-weight:700;text-align:center;text-decoration:none;">Reset My Password</a>
            </td></tr>
          </table>
          <p style="margin:0 0 28px;font-size:13px;line-height:22px;text-align:center;color:${color.secondaryText};">This link expires after <strong>${minutes} minutes</strong> and can be used only once.</p>
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${color.subtle}" style="width:100%;background-color:${color.subtle};border:1px solid ${color.divider};border-radius:8px;">
            <tr><td style="padding:18px 20px;">
              <p style="margin:0 0 8px;color:${color.text};font-size:14px;line-height:22px;font-weight:700;">Didn't request this?</p>
              <p style="margin:0;color:${color.secondaryText};font-size:14px;line-height:22px;">You can safely ignore this email. Your password will stay unchanged. For your security, don't share this link with anyone. Only the latest reset link works.</p>
            </td></tr>
          </table>
          <p style="margin:28px 0 8px;color:${color.secondaryText};font-size:12px;line-height:20px;">If the button doesn't work, copy and paste this link into your browser:</p>
          <p style="margin:0;word-break:break-all;overflow-wrap:anywhere;"><a href="${href}" style="color:${color.primary};font-size:12px;line-height:20px;text-decoration:underline;word-break:break-all;">${href}</a></p>
          <p style="margin:28px 0 0;color:${color.text};font-size:14px;line-height:22px;">The ${escapeHtml(brand.name)} Team</p>
        </td></tr>
      </table>
      <!--[if mso]></td></tr></table><![endif]-->
      <p style="margin:20px 0 0;color:${color.secondaryText};font-size:12px;line-height:20px;text-align:center;">${escapeHtml(brand.name)} &middot; Account security notification</p>
    </td></tr>
  </table>
</body>
</html>`,
  };
}
module.exports = { renderPasswordResetEmail };
