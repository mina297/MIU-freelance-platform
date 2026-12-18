# Member 1 — Task 2 account and security integration

18 December 2026. Authorized scope: complete Task 2 and remove browser account and
profile demo data from active account/profile routes. Marketplace, orders, finance,
help fixtures, appearance and language preferences remain outside this change.
Requirements checked: FR-V03, FR-S01, FR-C01, BR-03/BR-05/BR-12 and NFR-06/NFR-07.
This is incremental implementation, not production security certification.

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
- Own-session listing returns dates/IDs only; all-session sign-out revokes all
  sessions and reset links. IP limits use the existing bounded single-process
  limiter; browser origin, JSON bounds and secure transport checks are reused.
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

Migrations `20261218010000_account_security_profiles` and
`20261218020000_audit_context` were applied successfully to Supabase. Prisma Client
was regenerated. They add credential versions, PasswordReset, AuditEvent, Profile
and PrivateFile. New tables enable RLS and revoke browser-role grants. Existing
accounts remain; no local seed or browser account migration is performed.

See [email setup](../05-DEVELOPMENT/RECOVERY_EMAIL_SETUP.md). After changing backend
code/environment, restart the existing backend; a second server on port 3099 fails
with EADDRINUSE. Never put Resend/database/storage secrets in frontend variables.

## Boundaries and acceptance

- Automated backend service/HTTP checks use fictional doubles and transactional
  rollback simulations. Local PostgreSQL integration tests are not run in this
  checkout because optional `.env.test` is absent. Test guards remain local-only;
  tests must not be redirected to the runtime remote database.
- No real reset email has been sent by the agent. A configured key can be loaded
  without verifying provider permission, recipient limits or inbox delivery. The
  user must exercise recovery with the email used for the Resend test account, or
  configure a verified owned sender domain before sending to other recipients.
- Mail dispatch is currently in-process after the generic HTTP response, not a
  durable outbox. Process termination or a provider outage requires a new request.
  Production rollout needs a durable queue, operational delivery monitoring,
  distributed/account-level abuse protection and approved privacy/retention rules.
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

Latest verification: full backend 68/68, then final focused security/profile/file
checks 16/16. Full frontend 417/420 before fixing Retry translation and the remote
workspace/main-region assertion; both fixes passed focused follow-up checks. The
known unrelated footer mismatch remains. Frontend build passed; lint passed after
fixing test getters. No actual recovery-email delivery or browser interaction test
is claimed.
