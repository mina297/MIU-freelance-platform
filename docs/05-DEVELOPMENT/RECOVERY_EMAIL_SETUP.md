# Password recovery email setup

The app uses Express/Prisma accounts in Supabase PostgreSQL. It does not use
Supabase Auth's user directory or reset-password service. Resend sends the email;
Express generates and validates the reset token.

The email now includes a branded HTML body and plain-text alternative. Its pure
renderer is `backend/src/emails/templates/passwordResetEmail.js`; Resend transport
remains in `recoveryMailer.js`. The backend passes the existing account's first
name, safely escaped in HTML, with a generic greeting when absent. Expiry text and
backend expiry share `recoveryPolicy.js` (15 minutes).

The header reuses the existing MIU logo from
`frontend/src/assets/figma/miu-anniversary-logo.png` as an inline CID attachment;
it does not require a public logo URL or fetch a remote image. Backend-only
deployments should package that existing PNG and optionally set `EMAIL_LOGO_PATH`
to its local filesystem path. If the asset is absent/invalid, the email retains
its MIU Freelance text branding and usable reset button. The loader accepts only
a PNG up to 128 KiB. No extra service or frontend secret is required.

The template uses presentation tables, inline styles, system fonts and a mobile
media-query enhancement. Actual Gmail/Outlook/mobile rendering and live inbox
delivery still need manual acceptance. Resend CID references use
[`content_id` inline attachments](https://resend.com/changelog/embed-images-using-cid).

1. Create a [Resend account](https://resend.com/) and verify your account email.
2. Under [API Keys](https://resend.com/api-keys), create a sending-only key. Keep it
   in ignored `backend/.env` only. Do not paste it into chat, source files or Vite.
3. Configure these backend variables:

   ```dotenv
   APP_ORIGIN="http://localhost:5173"
   RESEND_API_KEY="YOUR_RESEND_KEY"
   MAIL_FROM="MIU Freelance <onboarding@resend.dev>"
   ```

   `APP_ORIGIN` must match the frontend you actually open, including its port.
   Production requires an HTTPS origin. No path, query or fragment is accepted.
4. Restart the backend. From the repository root:

   ```powershell
   npm --prefix backend start
   ```

   Stop the existing backend with Ctrl+C first; do not start two on port 3099.
5. For the Resend test sender, register/login with **your Resend account email**
   as a Client, then use Forgot password with that email. This avoids the MIU
   student-domain restriction while testing. Check Spam as well as Inbox.
6. Open the email link within 15 minutes and choose a matching new password
   (8–128 characters, a letter and a number). Sign in with the new password.
   The previous password and previous sessions should no longer work; the link
   must not work twice. Never share the link or paste it into an issue/commit.

The `resend.dev` sender is restricted to the Resend account's own email. To send
to other users, add and verify a domain **you own**, add the DNS records Resend
requests, and change `MAIL_FROM` to an address under that domain. You cannot use
`miuegypt.edu.eg` as the sender unless its domain administrator authorizes and
configures it. Turn off open/click tracking for reset emails.

Sources: [test-domain restriction](https://resend.com/docs/knowledge-base/403-error-resend-dev-domain),
[API-key permissions](https://resend.com/docs/dashboard/api-keys/introduction),
[verified domains and tracking](https://resend.com/docs/dashboard/domains/introduction),
[OWASP recovery guidance](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html).

Generic acceptance does not prove inbox delivery or that an account exists.
Wait at least 60 seconds before requesting another link for the same account.
Only the latest issued link remains usable; repeated requests during the cooldown
receive HTTP 429 with Retry-After, consistently for registered and unregistered
addresses, without sending another email. The form displays the remaining wait.
Old links are also
invalidated after successful reset, password change or all-session sign-out.
Unconfigured mail returns a clear unavailable message. Provider/network failures
do not expose account existence. Initial mail dispatch is in-process, so a server
restart during dispatch may require requesting another link; a durable outbox is
still needed before production rollout.

Verification on 18 December 2026: with an explicitly authorized recipient and an
active remote account, the existing reset service generated a real link and Resend
accepted the branded message (HTTP 200). Inbox arrival, email-client rendering and
live reset completion still require recipient acceptance. No recipient address or
reset secret is retained in this record.
