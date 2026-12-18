# Forgot / Reset Password security audit

Later authentication-policy work is recorded in
[AUTHENTICATION_SECURITY_POLICY](AUTHENTICATION_SECURITY_POLICY.md). It supersedes
the old generic-200 cooldown and single-process-limiter limitations below: current
cooldowns return generic 429/Retry-After for all identifiers and use shared
PostgreSQL buckets. Historical audit results below remain dated snapshots.

Date: 18 December 2026. Initial read-only findings were presented in chat; the user
approved the fixes before implementation. Scope is recovery and directly related
validation, issuance, sessions, email dispatch and tests. Existing unrelated local
changes are retained. No provider/authentication replacement, branch or commit.

## Implementation inspected

- Backend: `src/app.js`, `src/server.js`, `src/config/prisma.js`;
  `src/features/auth/accountSecurity.js`, `securityRoutes.js`, `securityValidation.js`,
  `passwords.js`, `recoveryMailer.js`, `recoveryEvents.js`, `loginLimiter.js`,
  `authJsonRequest.js`, `sessionCookie.js`, `sessions.js`, `loginUser.js`, `loginRoute.js`;
  `src/shared/audit.js`.
- Database: `backend/prisma/schema.prisma`, account/session/RLS migrations,
  `20261218010000_account_security_profiles`, `20261218020000_audit_context`,
  `20261218030000_reset_request_protection`.
- Frontend: `ForgotPasswordPage.jsx`, `ResetPasswordPage.jsx`, `AuthForm.jsx`,
  `securityApi.js`, `validation.js`, `contexts/AuthProvider.jsx`, `index.html`,
  `vite.config.js` and relevant route/provider/render/translation tests.
- Test infrastructure: backend unit/HTTP tests, `tests/integration/users.test.js`,
  `tests/integration/recovery.test.js`, guarded database setup/runner scripts.
- Configuration: environment-variable names/presence and configuration acceptance
  were checked without displaying values. Actual keys/URLs/passwords are omitted.

Actual stack: React, Express, Prisma 7, PostgreSQL, Node **scrypt**, and **Resend**.
Supabase hosts the runtime database; this flow does not use Supabase Auth.

## Current flow

1. Frontend normalizes/validates email and posts to `/api/v1/auth/forgot-password`.
2. Backend validates independently and applies an IP limit. Configured requests
   receive the same generic 200 before lookup/delivery, regardless of account
   existence. Missing mail configuration returns a global 503, not account status.
3. For an active account, an atomic conditional account-row update enforces a
   persistent 60-second issuance cooldown across IPs/processes. Inside that same
   transaction, old unused tokens are consumed, one new reset record is created,
   and issuance is audited. No new link is issued during cooldown.
4. A 32-byte cryptographically random secret is mailed through the backend. Only
   its SHA-256 hash is stored. The link uses trusted APP_ORIGIN, a URL fragment and
   15-minute expiry. The frontend removes the fragment on load and keeps the token
   only in component memory, not rendered text or browser storage.
5. Reset posts `{token,password,confirmPassword}` to `/api/v1/auth/reset-password`.
   Backend enforces types, strength/bounds, matching confirmation, unused/unexpired
   token, active account and matching credential version.
6. A transaction conditionally increments the user credential version, replaces
   the scrypt hash, consumes the token and all other reset links, revokes sessions
   and appends the audit event. Failed consumption/audit rolls the changes back.
   There is no reset auto-login; the UI offers Sign in with the new password.

## Findings and resolution

| Finding before this audit | Initial classification / impact | Resolution |
| --- | --- | --- |
| New issuance left earlier links unused | FAIL: an older delivered link remained valid until a successful reset/expiry. | Atomically invalidate prior links; database partial unique index permits one unused token/user. Existing duplicates were reduced to the newest before index creation. |
| IP-only, process-local throttling | NEEDS IMPROVEMENT: multiple IPs/restarts could repeatedly issue mail for one account. | Persistent `User.lastResetRequestedAt` with atomic 60-second cooldown; existing bounded IP limits retained. Global distributed IP quotas remain deployment work. |
| Missing frontend email/password confirmation checks | NEEDS IMPROVEMENT: unnecessary invalid requests and weaker immediate feedback. | Recovery/reset API wrappers validate locally before fetch; backend remains authoritative. |
| Delivery/dispatch errors silently disappeared | NEEDS IMPROVEMENT: operational failures could not be detected. | Fixed event codes with timestamp only; failed delivery consumes its token. No provider exception, recipient or secret is logged. Durable mail queue remains unimplemented. |
| Synchronous database initialization could escape the post-response catch | FAIL: an initialization exception could become an uncaught dispatch error. Found by a new failing HTTP test. | Promise boundary now includes `getPrisma()` and captures synchronous and asynchronous dispatch failures. Regression passes. |
| No real database race/full HTTP recovery tests | NOT IMPLEMENTED: mocks did not establish PostgreSQL concurrency or full new-password Login. | Added/executed isolated PostgreSQL integration tests, including concurrent consumption and issuance, rollback and actual HTTP reset/Login. |

## Security checklist after fixes

PASS here means inspected in source and/or verified by the tests specified below;
it is not a production security certification.

| Check | Classification | Evidence / limits |
| --- | --- | --- |
| Secure randomness and entropy | PASS | `randomBytes(32)`; independent 256-bit secrets. |
| No plaintext tokens in DB | PASS | Only SHA-256 tokenHash; unique hash constraint. |
| Server-side expiry | PASS | Initial lookup and atomic consumption both enforce expiry. |
| One-time/atomic consumption | PASS | Real PostgreSQL simultaneous requests have exactly one winner. |
| Previous links invalidated on issuance | PASS | Serialized issuance, updateMany + create transaction, partial unique index. |
| Correct account/FK/cascade | PASS | UUID user relation; deletion cascades to reset/session rows. Test fixtures are cleaned. |
| Password hashing and bounds | PASS | Existing scrypt N=131072/r=8/p=1 with random salt; policy 8–128 JS characters, letter + number. No bcrypt 72-byte truncation is introduced. |
| No hashes/secrets in API output | PASS | Safe account summaries; reset replies contain only status/message/errors. |
| Backend-only email credentials | PASS | Ignored backend env; fixed Resend HTTPS endpoint; redirects rejected. |
| Trusted URL / production HTTPS | PASS | APP_ORIGIN validation rejects untrusted path/credentials; production rejects HTTP. |
| Generic response/timing boundary | PASS | Account lookup and provider work occur after identical response; configured database-failure response also stays generic. |
| Rate limits | PASS / NEEDS IMPROVEMENT | Forgot 5/IP/15 min, Reset 10/IP/15 min, plus persistent account cooldown. IP counters remain single-process. |
| Validation/loading/double submission | PASS at source/automated scope | Backend and client checks; AuthForm busy ref, disabled controls and status/errors. Live browser interaction remains pending. |
| URL token handling/storage | PASS at source/SSR scope | Fragment parsed with URLSearchParams, removed with replace; token is not rendered or stored. |
| Third-party resources | NEEDS IMPROVEMENT | Google Fonts CSS/preconnect remains in the shared document. No confirmed token leakage: fragment is not an HTTP URL component, referrer policy is no-referrer, and inspected entry scripts are local. Browser/network acceptance and optional self-hosting remain deployment review. |
| Session revocation / old password / no auto-login | PASS | Actual PostgreSQL and HTTP checks deny old password/session and permit new-password Login; reset only clears cookie. |
| Durable dispatch / inbox delivery | NOT IMPLEMENTED verification boundary | Dispatch is in-process; provider is faked in tests. No real inbox delivery test was performed. |

## Tests executed and verified

- Final backend `npm test`: **74 passed, 0 failed**.
- Guarded `npm run test:db:setup`, then `npm run test:db`: **17 passed, 0 failed**.
  Seven migrations applied to a fresh disposable PostgreSQL 19 database on
  loopback port 56331. Tests used `miu_freelance_test`, not Supabase. Existing user,
  Login/session/cookie tests were included. The successful temporary server was
  stopped in the runner's finally block. Runtime `.env` was not repointed and no
  permanent `.env.test` was required. Earlier separate-process setup attempts
  failed with connectivity errors; those were not counted as successful tests.
- Focused frontend recovery/provider/render/registration and language checks:
  **14 passed, 0 failed**.
- Frontend `npm run lint`: passed. `npm run build`: passed, with the existing large
  chunk warning. `git diff --check`: passed (line-ending notices only).
- No full frontend rerun is claimed in this audit. The earlier unrelated footer
  assertion remains tracked separately. No browser/mobile/keyboard acceptance or
  live Resend delivery is claimed.

| Requested scenario | Executed result |
| --- | --- |
| Registered email | PASS: real HTTP issues a DB-backed link to an injected mailer. |
| Unregistered email | PASS: identical generic HTTP status/body. |
| Invalid email | PASS: client no-fetch and backend 400. |
| Valid token | PASS: real HTTP reset and password Login. |
| Invalid token | PASS: backend 400; no credential mutation. |
| Expired token | PASS: real DB expiry update is rejected. |
| Reused token | PASS: second use fails. |
| Simultaneous consumption | PASS: exactly one real PostgreSQL transaction succeeds. |
| Password mismatch | PASS: client no-fetch and HTTP 400. |
| Short/weak/oversized password | PASS: frontend policy tests and backend validation tests. |
| Sending failure | PASS: injected provider failure consumes token and emits a safe event. |
| DB/update failure | PASS: real transaction rollback on audit failure; generic HTTP dispatch failure tested. |
| Repeated Forgot requests | PASS: real DB parallel issuance/cooldown/new-link invalidation. |
| Limit exceeded | PASS: actual Forgot and Reset HTTP 429 checks. |
| New password Login | PASS: real HTTP and real service/DB Login. |
| Old password Login | PASS: denied after reset in real HTTP/DB. |

## Changes and required environment

Changes reuse the existing routes, mailer, Prisma client, transaction design and
scrypt helpers. New focused helpers are frontend pre-fetch validation and fixed
operational event logging. No duplicate recovery endpoint/provider was added.
Migration `20261218030000_reset_request_protection` was also successfully applied
to runtime Supabase, preserving accounts/passwords while invalidating older links.

Required backend variables: DATABASE_URL; optional DIRECT_URL for migrations;
APP_ORIGIN; RESEND_API_KEY; MAIL_FROM. Production also needs NODE_ENV=production,
AUTH_ALLOWED_ORIGINS and a correctly configured trusted HTTPS proxy/deployment.
No actual values belong in this report or frontend variables. Restart the backend
after code/environment changes.

Resend's test sender can send only to the Resend account's own email. Other
recipients need a verified domain owned/authorized by the project. See
[email setup](docs/05-DEVELOPMENT/RECOVERY_EMAIL_SETUP.md).

## Remaining limits and final status

The identified issuance, client validation, observability and missing-test issues
are fixed and covered by executed checks. Operational delivery is still in-process:
termination/provider failure can require a new request after the cooldown. A
durable outbox, delivery alerting/retry policy, token/audit retention cleanup,
distributed IP quotas, approved sender/domain, production HTTPS/proxy acceptance
and real inbox/browser testing remain production rollout work. Raw tokens must
not be added to a future outbox unencrypted or logged.

Final status: **core recovery behavior verified with real PostgreSQL/HTTP and
focused frontend checks; production delivery/interactive acceptance remains
pending.** No API key, password or usable token appears in this report.

## Branded email follow-up — 18 December 2026

At the user's request, the mailer now sends both HTML and plain text from a separate
pure renderer at `backend/src/emails/templates/passwordResetEmail.js`. It uses the
current MIU Freelance name, #c0001a primary, existing neutral palette and original
MIU logo, embedded byte for byte as a Resend CID attachment. A missing asset keeps
text branding; backend-only packages can set optional EMAIL_LOGO_PATH. There is no
remote image/tracking-pixel fetch or hardcoded website host in the template.

Only firstName is added to the recovery lookup/delivery data. HTML personalization
is escaped and control characters removed. The reset button and fallback URL come
from the existing trusted backend-generated URL. A shared recoveryPolicy constant
provides the 15-minute lifetime for backend and email. Password/hash fields are
not accepted/rendered by the template. Presentation tables/inline CSS and a mobile
enhancement support email-compatible layout without external fonts or JavaScript.

Validation: full backend **81/81** and focused template **7/7** passed; real
PostgreSQL/HTTP **17/17** was rerun after first-name propagation. Tests intercept
Resend rather than sending actual emails. No browser/email-client/inbox-delivery
acceptance is claimed. A self-contained local preview uses only fictional data
and an inactive `preview.invalid` URL; it is not a real password-reset link.
