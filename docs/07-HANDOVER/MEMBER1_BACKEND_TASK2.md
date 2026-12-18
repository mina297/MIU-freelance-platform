# Member 1 — Task 2 account and security integration

18 December 2026. Authorized scope: complete Task 2 and remove browser account and
profile demo data from active account/profile routes. Marketplace, orders, finance,
help fixtures, appearance and language preferences remain outside this change.
Requirements checked: FR-V03, FR-S01, FR-C01, BR-03/BR-05/BR-12 and NFR-06/NFR-07.
This is incremental implementation, not production security certification.

Task 2 implementation is complete in the scope below. Automated acceptance has
passed; live browser/mobile acceptance and inbox confirmation remain pending.
See the [security policy](../../AUTHENTICATION_SECURITY_POLICY.md) for the full
requirement matrix and production deployment boundaries.

Post-handover recovery fix: live Supabase diagnosis reproduced transaction error
P2028. Shared Prisma transaction limits are now 5 seconds to acquire / 15 seconds
to execute; the rate-limit lock/clock read saves one network round trip. After a
verified backend restart, Vite-proxied Forgot returned 200 then 429/Retry-After.
All 88 backend and 20 existing real-database tests passed again. A separate
slow-transaction rollback regression verifies the longer bounded execution window.
The user's earlier email link had been invalidated by a newer reset request; no
live password was changed by the agent.

Student UI correction: restored the original header/cards/tab design for remote
student profiles instead of the temporary plain-text view. Server account/profile
fields remain authoritative; unconnected work modules show unavailable states.
The focused profile/account/language group passed 13/13 and the student presentation
test passed again after final styling. Frontend lint/build passed; the existing
chunk-size warning remains. Live browser acceptance is still blocked by the
Computer Use initialization error.

## Implemented

- Existing email Register → automatic Login → cookie confirmation → `/profile`.
- AuthProvider uses only the backend account/session source. It no longer loads
  fixture identities, browser password verifiers or demo registration. Google
  preview account creation is disabled. Legacy `method=google` queries use the
  email form. Pure validators now live in `features/auth/validation.js`.
- Account/profile browser keys are removed on mount from local/session storage;
  no old identities, credentials or profile records are read or imported. This
  removal was explicitly requested. Other modules' keys and language/theme remain.
- Forgot-password sends a generic response independent of account lookup/delivery
  timing, then dispatches via Resend. Unconfigured mail returns 503 instead of
  pretending an email was sent. Random 256-bit reset secrets are stored only as
  SHA-256 hashes with 15-minute expiry and one-time consumption. The token is in
  the email URL fragment, retained in component memory and removed from the URL
  on load. Invalid/missing tokens never expose an email-only reset form.
- Reset and authenticated password change atomically replace the password hash,
  increment the credential version, revoke all sessions/reset links and audit
  the result. Current-password verification is mandatory for authenticated changes.
  Login/session resolution reject stale credential versions, including concurrent
  Login attempts verified before a password change or all-session revocation.
- Password history: reset and authenticated change reject the current password and the four before it (last 5). Only salted scrypt hashes are kept in `PasswordHistory` (RLS, no browser grants), written in the same transaction as the change. A rejected reset does not consume its link. Covered by fake-database unit tests only; no real-PostgreSQL test exists yet.
- Own-session listing returns dates/IDs only; all-session sign-out revokes all
  sessions and reset links. PostgreSQL-backed rolling limits are shared across
  backend instances: Forgot identifier 1/60 seconds, Forgot IP 5/15 minutes,
  Register IP 5/15 minutes, Login failures 5/email+IP/15 minutes plus an independent
  30-request IP budget. Reset and password-change IP budgets are documented in
  the security policy. Rejections include 429/Retry-After; the frontend displays
  a countdown. Explicit trusted proxy configuration rejects blanket trust.
  Browser origin, JSON bounds and secure transport checks are reused.
- Successful reset, password change and all-session revocation discard in-flight
  frontend session reads before a fresh server check. A late pre-change response
  cannot restore a revoked identity in the UI.
- Shared role/ownership checks and append-only audit writer are available for
  other modules. Audit events include actor, action, target, reason, outcome and
  server time, with no password, token, email or arbitrary request payload.
- `/profile`, `/profile/edit`, `/students/:id`, `/clients/:id` now fetch backend
  profiles and expose loading, unavailable, validation and retry states. Fresh
  profiles contain no invented work, reviews, photos or qualifications. Profile
  fields are server-allowlisted; account IDs, names, roles and verification badges
  are server-derived. Optimistic versions reject stale saves. Profiles are private
  by default; public lookup returns only published, active student/client profiles.
- Task 2's protected file interface reads private metadata and requires owner
  access by default. Other modules must inject an explicit assignment/participant
  policy for shared access. Downloads are proxied bytes, capped at 10 MiB, attachment
  only, audited, and expose no storage keys or service-role credentials.

## Database and setup

All nine current migrations through `20261218050000_password_history` were applied
successfully to Supabase. Prisma Client was regenerated. These include credential
versions, PasswordReset, AuditEvent, Profile, PrivateFile, reset issuance protection
and shared rate-limit storage. Private tables enable RLS and revoke browser-role
grants. Existing accounts remain; no local seed or browser account migration is
performed. The backend requires `AUTH_RATE_LIMIT_SECRET` (at least 32 random
characters, identical on every instance), in addition to its database settings.

See [email setup](../05-DEVELOPMENT/RECOVERY_EMAIL_SETUP.md). After changing backend
code/environment, restart the existing backend; a second server on port 3099 fails
with EADDRINUSE. Never put Resend/database/storage secrets in frontend variables.

## Boundaries and acceptance

- Backend service/HTTP tests and 20 real PostgreSQL integration tests passed.
  Integration tests used a disposable, guarded local database via the test-only
  environment variable; no persistent `.env.test` was required. The website still
  uses remote Supabase. Tests must not target the runtime remote database.
- With the user's explicit recipient authorization, the existing reset service
  issued a real link for their active remote account and Resend accepted the
  branded message with HTTP 200 on 18 December 2026. No password was changed.
  This proves provider acceptance, not inbox arrival/rendering or link use; those
  require recipient confirmation. No email address, token or provider secret is
  recorded here. Other recipients still require an authorized sender domain.
- Mail dispatch is currently in-process after the generic HTTP response, not a
  durable outbox. Process termination or a provider outage requires a new request.
  Production rollout needs a durable queue, operational delivery monitoring,
  deployed proxy verification and approved privacy/retention rules. Distributed
  and identifier-level abuse limits are implemented in PostgreSQL.
- Profile publication/text editing are remote-backed. Avatar/portfolio uploads,
  review/history aggregation, the full previous demo settings panels and shared
  messaging/verification uploads belong to later module work; no mock success is
  substituted. The private storage reader requires a private bucket, backend key
  and module-created metadata; it does not provision uploads by itself.
- Legacy stores/components remain for isolated previews/tests or consuming modules;
  they are no longer the active routed account/profile source. Demo dashboards and
  marketplace identities are not silently converted into real Supabase accounts.
- Browser visual/mobile/keyboard acceptance remains pending because Computer Use
  initialization is unavailable in this environment. Existing footer-copy suite
  failure and large build-chunk warning are tracked separately.

Validation results are recorded in [Testing Strategy](../05-DEVELOPMENT/TESTING_STRATEGY.md).

Latest backend verification: 88/88 unit/HTTP tests and 20/20 real PostgreSQL tests.
Security-policy frontend checks passed 36/36; route/provider/registration regression
checks passed 18/18 (groups overlap). After the final session-read fix, the focused
controller/provider/recovery/policy group passed 17/17, and frontend lint/build
passed. Earlier full frontend results were 417/420 before two related fixes passed
focused follow-ups; the unrelated footer mismatch remains. No full frontend green
suite, inbox arrival, live link click-through or browser interaction is claimed.

## Integration with main (18 December 2026)

Merging `origin/main` exposed three conflicts with the marketplace, finance and
committee modules. Resolution:

- **Audit table:** both modules defined `AuditEvent`. It is now one table (nullable
  `actorId`, `targetType` default `ACCOUNT`, text `targetId`, optional `reason`,
  `outcome` default `SUCCESS`). `shared/audit.js` (account events, strict allowlists)
  and `modules/audit` (committee/admin decisions) both write it. Migration
  `20261218130000_add_committee_accounts_and_audit` was made idempotent because the
  account migrations had already created the table; `20261218170000_unify_audit_events`
  reconciles the shape. A development database that applied the original `130000`
  before the account migrations must be reset (`prisma migrate reset`).
- **Identity for module routes:** `features/auth/attachSessionUser.js` sets `req.user`
  from the server session cookie only, for the marketplace, finance and committee
  routes (cookie-authenticated writes also require an allowed origin).
  Without a valid session those routes answer 401.
- **Database exposure:** `20261218180000_protect_marketplace_tables` enables RLS and
  revokes browser-role grants on every public table. Re-run the same protection when
  a later migration adds tables.
- **App wiring:** `app.js` keeps the account routers and mounts the module router with
  its own JSON parsing and error format.

Status: unit tests pass with fake databases. The new migrations (`130000` retry,
`140000`, `150000`, `160000_google_sign_in`, `170000`, `180000`) were not applied to
Supabase in this change; the earlier `130000` attempt is recorded as failed there and
must be marked rolled back first (`prisma migrate resolve --rolled-back`).
