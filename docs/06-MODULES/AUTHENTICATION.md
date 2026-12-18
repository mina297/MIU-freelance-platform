
---
title: Authentication Module
type: module
status: planned
tags: [MIU, authentication, accounts]
---

# Authentication Module

18 December policy update: see
[Authentication Security Policy](../../AUTHENTICATION_SECURITY_POLICY.md), which
supersedes earlier rate-limit defaults. Shared PostgreSQL buckets protect Register,
Login and recovery across instances. Forgot's 60-second normalized-identifier limit
returns private generic 429/Retry-After for registered and unregistered addresses.
Login allows five rolling failures per email/IP pair, with a separate IP request
budget and no global attacker-triggerable hard account lock. New reset records
have an explicit 900000 ms createdAt-to-expiresAt lifetime. The user approved
immediate native disabling for Reset only; all auth forms disable during cooldown
and ignore duplicate in-flight submissions. Existing auth/session/provider design
is preserved; no SRS requirement is automatically marked complete.

The [Member 1 Task 1 review](../07-HANDOVER/MEMBER1_BACKEND_TASK1.md) records
foundation verification: 6 unit/HTTP tests, 2 local PostgreSQL integration tests,
local fictional seed checks and a successful read-only Supabase connection.
Task 2 now proceeds incrementally with Express by explicit user choice.

## Task 2 completion update — 18 December 2026

Student profile presentation follow-up: `/profile` and published student pages
reuse the original header, cards and seven tabs with remote account/profile fields.
The temporary plain-text student presentation was a profile integration regression,
not a password-reset redirect or account-role change. Legacy mock/browser records
remain excluded. Unconnected work modules show explicit unavailable states rather
than fictional history. Remote editing and session security keep their existing
routes; login destination remains `/profile`.

Remote recovery follow-up: an actual request reproduced Prisma `P2028` in the
rate-limit transaction against Supabase. The shared Prisma client now bounds
transaction acquisition at 5 seconds and execution at 15 seconds; the rate-limit
row lock and database-clock read use one materialized CTE to reduce a round trip
while reading the clock after acquiring the lock. Atomicity and fail-closed
behavior are preserved. No rate-limit windows or token validity rules changed.
After restarting the backend, real requests through Vite returned 200 followed by
429/Retry-After rather than 500. Four separate remote store operations also passed.
The 88 backend and 20 database integration checks passed after the change.
An additional targeted slow-transaction/rollback regression is recorded in the
security policy. A newer reset request invalidates older email links; always open
the most recent email. No real account password was changed during diagnosis.

Email presentation follow-up: Forgot Password now uses a separate HTML/text renderer
with MIU Freelance branding, the existing embedded logo, escaped first-name greeting,
real reset URL/button, 15-minute expiry and ignore-request security notice. Shared
recoveryPolicy constants keep displayed/backend expiry aligned. Resend remains the
provider; keys, token generation, hashing and session semantics are unchanged.
See [email setup](../05-DEVELOPMENT/RECOVERY_EMAIL_SETUP.md) for asset packaging.

Audit follow-up: reset issuance now serializes through a conditional User-row
update, enforces a persistent 60-second account cooldown, and invalidates previous
unused links before creating the new one in the same transaction. A partial unique
index independently permits only one unused reset token per user. Client email and
password validation run before fetch; backend validation remains authoritative.
Fixed operational failure events contain no recipient/provider error or secret.
Real PostgreSQL race/rollback and HTTP reset/Login tests now pass; the earlier
isolated-database test limitation below has been superseded for this audit.
See [the security audit](../../PASSWORD_RESET_SECURITY_AUDIT.md).

The [Task 2 handover](../07-HANDOVER/MEMBER1_BACKEND_TASK2.md) records the current
implementation and supersedes earlier local recovery/profile boundaries below.
Recovery now uses expiring one-time email tokens through Resend; password changes
require the current password. Password/reset/all-session revocation invalidate
credential versions and sessions. Shared role/owner guards, controlled audit
events and an owner-default private-file read interface are implemented.

The routed account/profile source no longer uses localAuthStore, fictional Google
accounts or browser profile edits. Old account/profile keys are removed on mount
without migrating credentials. Email Register still automatically signs in and
opens `/profile`; profile text is persisted remotely and private until explicitly
published. Other modules' fixtures and language/theme preferences remain outside
this user-authorized scope.

The private Resend key/configuration loads, but actual inbox delivery and browser
acceptance have not been tested. The existing running backend needed restart to
load new routes; its recovery endpoint returned 404. Setup and manual acceptance
steps are in [Recovery email setup](../05-DEVELOPMENT/RECOVERY_EMAIL_SETUP.md).
Mail durability/distributed abuse controls, profile uploads and the full previous
demo settings panels remain later integrations, not completed production claims.

## Task 2, part 1 — Registration validation only

`backend/src/features/auth/registrationValidation.js` provides pure server-side
validation for the existing email registration fields. It accepts lowercase
`student`/`client` and maps them to database roles. It trims names and lowercases
trimmed emails, preserves passwords exactly, requires matching confirmation and
explicit boolean consent, and accepts Egypt from the current initial country list.
The existing frontend student `@miuegypt.edu.eg` rule is preserved; this is not
proof of email ownership, identity or MIU affiliation.

Server input bounds are 100 characters per trimmed name, 254 per email and
8–128 per password, with a letter and number matching the current frontend minimum.
Optional email subscription must be a boolean and defaults to false. Unknown
fields, including IDs, password hashes, access/verification statuses and agreement
timestamps, are rejected. Successful data is private service input containing the
password and must never be echoed in an HTTP response or log. Failed results
contain field errors only. The validation helper itself does not query or write
the database; the persistence service is recorded in part 3 below.

No registration endpoint, session or database write is introduced by this part.
The user requested explanation and approval between parts. Requirements checked:
FR-V03, FR-S01, FR-C01, BR-03 and NFR-06/NFR-07; none is complete from validation alone.
Validation: all 13 backend unit/HTTP tests passed, including 7 new registration
tests for normalization, roles, privileged fields, malformed data and boundaries.
No database or frontend checks were needed for this pure helper.

Email follow-up: a focused parity test compares the backend and actual frontend
validator for 15 email inputs across both public roles (30 combinations), including
uppercase/outer whitespace, malformed values and lookalike university domains.
All 8 registration tests passed. Backend additionally limits email to 254
characters. Duplicate-email lookup/unique-error handling is implemented in part 3;
this validator does not query the database.

## Task 2, part 2 — Password hashing and verification

`backend/src/features/auth/passwords.js` exports async `hashPassword(password)`
and `verifyPassword(password, storedHash)`. Both use Node's built-in scrypt with
the existing seed parameters N=131072, r=8, p=1, a random 16-byte salt and a 64-byte
key. Stored format remains `scrypt$131072$8$1$saltHex$keyHex`; existing seed records
need no conversion. The seed script now reuses the shared hashing helper while
preserving its existing export and local-only target guard. No seed was executed.

Helpers preserve password spaces/Unicode and accept non-empty strings up to 128
characters; registration validation remains responsible for strength rules.
Verification parses only the supported fixed format and parameters before doing
expensive work, returns false for malformed/unsupported hashes and uses
`timingSafeEqual` for equal-length derived keys. Crypto operational errors propagate
to future callers rather than being treated as a wrong password. This is not a
claim that an entire future Login response is timing-safe. See
[Node crypto documentation](https://nodejs.org/api/crypto.html#cryptoscryptpassword-salt-keylen-options-callback).

All 19 backend unit/HTTP tests passed, including 5 new password tests covering
correct/incorrect passwords, independent salts, old format compatibility, Unicode,
whitespace, size limits, corrupted hashes and unsupported work parameters.
No dependencies, schema changes, database writes, endpoints, sessions or frontend
changes were introduced. Requirements supported: NFR-06 and future FR-S01/FR-C01.
Account persistence is implemented in part 3; credential checking is in part 5.

## Task 2, part 3 — Registration persistence service

`backend/src/features/auth/registerUser.js` exports `registerUser(values, prisma)`.
The caller supplies the shared client or a local test transaction. The service
validates before touching the database, checks the normalized email, hashes the
password and inserts only allowlisted fields. New public accounts are always
ACTIVE/PENDING and limited to Student/Client. `termsAcceptedAt` is generated by
the server only after explicit consent; this records the supplied agreement event,
not approval of the still-pending policy wording or verification of identity/email.

Existing records are not updated on a duplicate. Prisma's unique constraint is
also handled through P2002 when an intervening insert makes the lookup stale.
The database email index remains case-sensitive; this service normalizes all new
emails before lookup/insertion. Other writers must follow the same convention.
Database/crypto operational errors propagate for the HTTP handler to sanitize.

Results are either `{ ok: false, errors }` (plus `code: EMAIL_IN_USE` for duplicates)
or `{ ok: true, user }`. User fields are
explicitly selected: ID, names, email, database role/access/verification statuses,
country and subscription preference, plus derived displayName. Neither passwords
nor password hashes are selected or returned. Lowercase frontend role/status
mapping remains for frontend integration. The HTTP wrapper is added in part 4
below; this service does not itself expose a route, session or email. No schema
changes or Supabase writes were performed during development of these parts.

Requirements checked: FR-V03, FR-S01, FR-C01, BR-03, NFR-06/NFR-07. These are partial
account workflow implementation, not completion of authentication requirements.

Validation: all 22 unit/HTTP tests and 4 local PostgreSQL integration tests passed.
The new checks cover validation before database access, normalized duplicate lookup,
operational failure propagation, real Student/Client persistence, server consent
timestamps, safe returned fields and a stale-lookup unique conflict. All integration
writes rolled back; no remote accounts were created and no frontend changed.

## Task 2, part 4 — Register HTTP endpoint

`POST /api/v1/auth/register` now accepts JSON and invokes the registration service.
The route is feature-owned in `registerRoute.js`; `createApp({ getPrisma })` mounts
it and supports isolated test transactions. The default factory loads the shared
Prisma client only after valid input. Health remains database-independent.

Responses: 201 for creation, 400 for validation/malformed JSON, 409 with
`EMAIL_IN_USE` for duplicate lookup or unique conflict, 413 for oversized input,
415 for unsupported content type/charset/compression, and a sanitized 500 for
operational errors. Input is capped at 16 KiB of uncompressed JSON. Responses use
`Cache-Control: no-store`. Request bodies, database errors and stack traces are
never echoed or logged by the handler. Contract and example input are documented
in [API Contracts](../04-ARCHITECTURE/API_CONTRACTS.md#implemented-email-registration).

The endpoint returns safe own-account data with database enums, not credentials.
No session, cookie, email delivery, verification approval or React wiring is added.
Frontend mapping, Login HTTP/session security, deployment rate limiting and the rest of
Task 2 remain pending. Requirements checked: FR-V03, FR-S01, FR-C01, BR-03,
NFR-06/NFR-07; complete authentication is not claimed.

Validation: all 27 unit/HTTP tests and 5 local PostgreSQL integration tests passed.
The new HTTP tests cover creation for both public roles, validation/privileged
input, duplicates, malformed/oversized/unsupported requests and safe error output.
A real HTTP-to-PostgreSQL test verified persistence, password hashing, normalized
duplicate rejection and rollback. No remote registration requests were executed.

## Task 2, part 5 — Login credential check

`loginValidation.js` accepts only email/password, validates their types and bounds,
normalizes email and preserves the supplied password. The existing 254-character
email and 128-character password maximums apply. Registration-only strength and
student domain requirements are not reapplied to already provisioned accounts.
Roles and account/verification statuses can never be supplied by the caller.

`loginUser(values, prisma)` reads the normalized email and the stored hash through
the supplied shared client/test transaction, checks scrypt credentials and requires
ACTIVE account status. Missing users, wrong passwords, malformed stored hashes,
SUSPENDED, BANNED and DEACTIVATED accounts return the same `INVALID_CREDENTIALS`
code and generic form message, with no user fields. Missing-account requests with
valid input use a dummy scrypt hash to avoid skipping the expensive password work;
this is not a guarantee that complete request timing cannot vary.

Success returns `{ ok: true, user }` using the shared `accountSummary.js` allowlist
also used by registration. Credential and other private fields are stripped even
when the selected record contains them. The database role is preserved (including
privately provisioned Admin); pending/rejected verification does not itself prevent
credential checking or grant marketplace eligibility. Operational failures propagate.

This is an internal credential check only: it does not authenticate an HTTP request,
create a session, set cookies, issue tokens or change the database. The session
resolver in part 6 checks current account status; protected HTTP requests still
need it wired into authentication middleware. No Login
endpoint or frontend integration is added in this part. No remote records were read
or written for these tests. Related requirements: FR-S01, FR-C01, FR-A01, BR-05,
NFR-06/NFR-07; these requirements remain partially implemented.

Validation: all 32 unit/HTTP tests and 6 local PostgreSQL integration tests passed.
These include existing Register regressions after sharing the account summary.
Database integration writes were rolled back; no Supabase operation was performed.

## Task 2, part 6 — Persistent session helpers

`sessions.js` provides internal `createSession(userId, prisma)`,
`getSessionUser(token, prisma)` and `revokeSession(token, prisma)`. Creation must
follow successful credential verification; there is no public creation route.
The service rechecks active status, issues a random 32-byte token and stores only
its SHA-256 hash. Raw tokens are returned to trusted future cookie code, never
account JSON/logs. Passwords still use slow scrypt; high-entropy session tokens
use SHA-256. Failed storage operations propagate rather than granting access.

Initial development timeout policy: 8 hours absolute and 30 minutes idle. Token
syntax, expiry, revocation, idle age and current account status are checked on the
server. Successful resolution returns the safe own-account summary and conditionally
updates lastSeenAt without extending absolute expiry. The activity update also
checks revocation/expiry/activity/current active user, preventing revival after a
failed concurrent check. Revocation is token-specific and idempotent.

The Session table and User.sessions relation are documented in
[Data Models](../04-ARCHITECTURE/DATA_MODELS.md#session-persistence--task-2-part-6).
Migration `20261217190000_add_sessions` was applied to local miu_freelance_test only.
Neither Supabase nor local development was migrated by this part. Apply the new
committed migration to the intended deployment before wiring Login HTTP. No existing
migration was edited and no remote session/account was created.

Prisma schema validation and generation passed. All 39 unit/HTTP tests and 8 local
PostgreSQL integration tests passed, covering token uniqueness/hash-only storage,
timeouts/activity, revocation isolation, inactive accounts and rollback. This policy
is implementation configuration, not an SRS deadline change. See
[OWASP session guidance](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet).

Login issuance, HttpOnly/Secure/SameSite cookies, CSRF/origin controls, request
authentication, logout HTTP, deployment rate limits, invalidation on password/admin
security changes, cleanup/retention and React integration remain pending. This
supports FR-S01/FR-C01 and NFR-06/NFR-07 but does not complete authentication.
Frontend demonstration sessions remain separate.

## Task 2, part 7 — Login HTTP, cookies and Supabase session deployment

`POST /api/v1/auth/login` now calls the credential service, creates a session and
sets an HttpOnly, host-only, SameSite=Lax cookie. The JSON body includes only safe
account fields, never tokens/hashes. Issuance and old-cookie revocation are one
transaction; wrong credentials revoke the supplied valid-format old session.
Inactive accounts cannot receive a new session. Unexpected storage failures clear
the browser cookie and return sanitized JSON, with no successful login claim.

Development HTTP uses `miu_session`; production uses Secure `__Host-miu_session`,
Path=/ and no Domain, and requires HTTPS. No proxy is trusted by default. Both
Register/Login use shared bounded JSON input, no-store and exact Origin/Fetch
Metadata checks. Browser origins default to localhost/127.0.0.1 ports 5173/3099;
production requires AUTH_ALLOWED_ORIGINS. Non-browser requests without those
browser headers remain supported. Login has a bounded, single-process 10-attempt
per-IP/15-minute limit; restart resets it and distributed limiting remains pending.
See [API Contracts](../04-ARCHITECTURE/API_CONTRACTS.md#implemented-email-login-and-cookie-issuance).

The Session migration was applied to Supabase after explicit user approval.
A read-only inspection found RLS disabled on User/Session, so new immutable
migrations enable RLS and revoke PUBLIC/anon/authenticated table privileges. No
browser policies are added: Express/Prisma owns access through its trusted database
role. Local and remote migration applications passed. Remote verification confirmed
RLS=true and no table access for either browser role; the backend still reads both
tables, with User count 0 and Session count 0. No remote fixture records were created.
Local development was not migrated. See
[Supabase RLS](https://supabase.com/docs/guides/database/postgres/row-level-security).

All 46 unit/HTTP and 10 local PostgreSQL tests passed. Checks cover cookie flags,
HTTPS enforcement via an explicitly trusted test proxy, rotation, generic failures,
origin rejection, parser limits, rate limiting, sanitized storage failures, actual
HTTP/database persistence and rollback, plus auth-table RLS/grant metadata. The HTTP
test transaction adapter maps issuance to the outer rollback transaction. A live
browser/deployed HTTPS/CORS flow has not been tested.

Part 8 adds Logout and /users/me. Applying authentication/authorization to other
APIs, password recovery/settings, audit integration, global security-change
revocation, distributed limits, cleanup and frontend integration remain pending. This advances FR-S01,
FR-C01, FR-A01 and NFR-06/NFR-07 without claiming all of Task 2 complete.

## Task 2, part 8 — Current user and Logout HTTP

`sessionRoutes.js` mounts `GET /api/v1/users/me` and `POST /api/v1/auth/logout`.
The shared `requireSession` middleware resolves the cookie through getSessionUser,
attaches only safe own-account fields as req.auth.user and fails closed on missing,
invalid or unavailable sessions. The route composes origin and secure-transport
guards before authentication. It never uses a supplied user ID or bearer/query token.
Current-user checks refresh server activity, not the absolute session lifetime.

Me returns 200 with safe account data or uniform 401/UNAUTHENTICATED for absent,
malformed, revoked, expired, idle or inactive-account sessions; failed checks clear
the cookie. Logout requires the shared JSON/origin/HTTPS controls and an empty
object/no body. It revokes only the cookie's session, clears that cookie and returns
200 `{ ok: true }` even for missing/unknown/already-revoked sessions. Other sessions
are preserved. Body identity/token fields, arrays and null are rejected. No GET
Logout is registered. Operational failure returns sanitized 500 and clears the
browser cookie without claiming successful server revocation. All responses disable
caching. See [contracts](../04-ARCHITECTURE/API_CONTRACTS.md#implemented-current-user-and-logout).

All 54 unit/HTTP and 11 local PostgreSQL tests passed. Coverage includes cookie-only
identity, prevention of account selection through query IDs, invalid session states,
idempotent Logout, retained parallel sessions, origins, HTTPS cookie clearing and
safe storage errors. The real cookie/DB journey verifies Login → Me → Logout →
401, repeated Logout and suspension; fixture account/session writes roll back.
No schema or Supabase changes were needed. Browser/React integration is pending.

Requirements advanced: FR-S01, FR-C01, FR-X01, NFR-06/NFR-07. Role/ownership guards
on other modules, password recovery/security settings, audits, global revocation,
cleanup and frontend integration remain pending; Task 2 is not marked complete.

## Task 2, part 9 — Frontend email registration

On 18 December 2026, AuthProvider.register was connected to registrationApi.js and
the real Register API. The browser validates the existing role/email/consent rules,
the current Egypt country list and backend-compatible name/email/password bounds,
then sends an explicit field allowlist. Email/name normalization preserves the
password exactly. Browser-local registration/profile/session creation is not used
for email registration. Existing demo sessions are not overwritten by registration.

Success requires HTTP 201 with matching safe account confirmation and shows
RegistrationSuccess on the same route, focusing its heading and announcing status.
It does not call Login, open a protected profile, write local account storage or
claim authentication/verification. The page explicitly says saved-account sign-in
is not connected yet. Confirmation data contains only account ID/email. The shared
form supports field maxLength and a server-persistence notice, with disabled/busy
submission and cleared password fields. Email text wraps for narrow layouts.

Duplicate and validation errors appear in the form. Operational errors are generic;
timeouts/lost or invalid responses say registration could not be confirmed, since
the server may already have saved. Requests are aborted after 20 seconds, with no
automatic POST retry or local mock fallback. New copy has draft Arabic translations.
Google preview, Login, recovery and account-management flows remain local; their
existing credentials and audit records are not migrated or deleted by this step.

Vite proxies `/api` to the configured default development backend at 127.0.0.1:3099,
preserving the browser Origin. Production needs its own same-origin reverse proxy.
Database secrets stay in the backend. See [frontend setup](../../frontend/README.md).

Validation: all 30 focused registration API/proxy/provider/render, route, language
and Google-preview tests passed; lint and build passed (existing bundle-size advisory
remains). The full suite found the documented existing public-footer mismatch and
two stale/missing registration/localization assertions, both corrected and retested
in the focused run. No claim of a fully green full-suite rerun is made. Computer Use
browser and native fallback initialization failed with `failed to write kernel assets`
and `The system cannot find the path specified`; live keyboard/mobile/visual checks
remain pending. Test HTTP calls used an isolated local backend response stub; no
Supabase account/session writes were performed by these frontend tests. Backend
persistence was covered by the preceding increment's PostgreSQL tests.

Requirements advanced: FR-V03, FR-S01, FR-C01, NFR-02/NFR-03 and NFR-06/NFR-07.
Frontend Login/session hydration/Logout, recovery, role/ownership backend guards,
security settings, audits and remaining Task 2 work are not marked complete.

## Task 2, part 10 — Frontend Login, restoration and Logout

18 December 2026: this increment supersedes part 9's pending Login limitation and
older local credential/session instructions. Requirements checked: FR-V03, FR-S01,
FR-C01, role permissions and NFR-06/NFR-07. No complete authentication/recovery
requirement is claimed; verification, recovery and account administration remain
separate work.

`authApi.js` sends Login to Express with same-origin cookies, maps safe active
server accounts, and exposes current-user and Logout requests. `serverSession.js`
is the single session controller consumed by AuthProvider. Login must confirm the
issued cookie with `/api/v1/users/me` before granting frontend access. Passwords,
session tokens and database credentials are not stored in browser storage. Runtime
database data uses the configured Supabase connection; local PostgreSQL is not
required to run the website.

Refresh restores the server session. Route changes and returning to the visible
tab recheck it. Protected pages wait during checks and fail closed with a retry
alert on operational errors; public pages remain accessible. Cookie mutations are
serialized and stale reads cannot restore a logged-out identity. Logout clears
frontend access immediately, revokes the server session, and offers revocation
Retry if completion cannot be confirmed rather than silently restoring it.

Registration still confirms creation without auto-login, now with a Sign in link.
Student/client Login opens `/profile`; provisioned Admin uses an authorized return
route or its workspace. Ordinary Login does not accept local fixture credentials.
Google completion is an explicit local preview and first revokes the server cookie.
Saved accounts cannot use simulated recovery, password changes, account status or
country administration. Profiles, portfolios and marketplace features remain
prototype stores; creating an empty profile presentation does not persist a remote
profile. Future feature APIs must authorize independently through the backend.

Validation: all 38 focused frontend API/controller/provider/render/proxy/route and
Google-preview tests passed, as did lint/build. Read-only Supabase connectivity
passed with 0 users; no remote accounts or test sessions were created. A new
frontend client/controller-to-HTTP/PostgreSQL integration test is present but was
not run because optional isolated `.env.test` is absent. Existing database test
guards remain local-only and must not target Supabase runtime data. Live browser
acceptance remains blocked by the Computer Use kernel-assets initialization issue;
SSR tests do not establish keyboard/mobile acceptance. The earlier full-suite
footer-copy mismatch and build chunk-size warning remain open.

## Task 2, part 11 — Automatic sign-in after registration

By explicit user request, successful student/client email sign-up now signs in
automatically and opens `/profile`. This supersedes the separate sign-in screen
described in parts 9–10. Requirements: FR-V03, FR-S01, FR-C01 and NFR-06/NFR-07;
pending identity verification and role restrictions remain unchanged.

AuthProvider first awaits confirmed Register success, then calls the existing
server session Login with the submitted password and confirmed email. The existing
Login controller confirms the HttpOnly cookie through current-user before success.
Only the newly created account's confirmed identity opens the profile. Passwords
remain submission-local and are cleared by AuthForm; no credential storage added.
Register HTTP remains creation-only and its API contract is unchanged.

If account creation succeeds but automatic sign-in fails, the existing confirmation
now explicitly explains the failure and offers manual Sign in. Registration is
never retried automatically. Validation/duplicate failures never attempt Login.
All 38 focused frontend tests, lint and build passed, including provider checks for
the automatic flow, fallback and duplicate-email rejection. No remote test data was
written. Browser interaction acceptance remains pending.

## Initial backend account schema — 17 December 2026

Supabase connection configuration is prepared with separate runtime and migration
URLs using the existing Prisma 7 config. A read-only runtime connection check passed
against Supabase with User count 0 after configuring the Supabase CA and full TLS
verification. Migration deployment was reported successful by the user; no local
users have been transferred. Tests force both URLs to the local
test database. This supports NFR-06/NFR-16 infrastructure preparation and does not
implement authentication or complete FR-S01/FR-C01. See
[Supabase setup](../../backend/README.md#supabase-connection-preparation--17-december-2026).

The Phase 2 `User` definition exists in `backend/prisma/schema.prisma`, with
Student, Client and Admin (Super Admin) roles for the current increment.
Committee implementation is deferred by current team direction. Account activity
and verification status are modeled separately, matching the frontend concepts.
Registration name/country/email preference fields are represented; agreement time
is nullable and must only be set for an actual agreement event. Password storage
is a required hash field, not a hashing implementation.

Initial migration `20261217150219_init_users` creates the `User` table, its enum
types and unique email index, and has been applied to the local development
database. A shared JavaScript/CommonJS Prisma Client now exists at
`backend/src/config/prisma.js`; the read-only `npm run db:check` verified User
access on 17 December 2026. Local seeds now create fictional Student, Client and
Admin accounts with salted scrypt password hashes and stable UUIDs. By explicit
user direction the Admin is ACTIVE/APPROVED; Student and Client are
ACTIVE/PENDING. This does not establish real identity verification. Repeated
seeding kept 3 users and preserved existing credentials and statuses. See
[seed setup](../../backend/README.md#local-development-seed-accounts).

A separate `miu_freelance_test` database now supports explicit integration tests
without using development data. Four unit tests and two database integration
tests passed on 17 December 2026; database test writes were rolled back. See
[backend test setup](../../backend/README.md#separate-test-database).

The initial schema increment did not implement authentication or sessions. The
Task 2 parts above now validate/hash/persist public registrations and verify login
credentials; part 6 adds persistent session helpers and part 7 adds Login cookie
issuance, and part 8 adds current-user/Logout HTTP. Authorization on other modules
and frontend integration remain pending.
Existing frontend mock behavior remains until Register/Login API
integration, when mock accounts will be replaced as requested by the user.

Requirements checked: FR-V03, FR-S01, FR-C01, FR-A01, FR-X01, BR-03,
NFR-06–NFR-08. No requirement is marked complete by this schema definition.

## Owner settings security — 3 December 2026

Student profile settings reuse the existing local account store. The owner-only
password change verifies the current demo credential, validates the replacement
and confirmation, saves a new salted verifier and records a credential-free audit
event. Wrong-current/invalid/inactive requests cannot change the stored credential.
Current sign-in email is exposed through an active-owner-only safe selector.
Email/phone changes in settings remain local requests and do not change sign-in
or send verification. Two-factor and all-devices controls disclose their prototype
limits; account deletion/deactivation only records a simulated request. Sessions
remain memory-only. See [Freelancer Settings](FREELANCER_SETTINGS.md).

## Profile landing after authentication — 26 November 2026

Current user direction sends Student and Client accounts to `/profile` after
every successful email sign-in and email/fictional-Google registration. This
supersedes the dashboard/homepage/setup destinations below, including preserved
return URLs for these two roles. Staff sign-in and validated staff return paths
retain their existing behavior. The private profile route derives its ID and
role from the active session; public profile URLs retain their own access rules.

Registration still creates the minimal public profile shell. Setup screens remain
available on their existing student-only routes, but are no longer the automatic
registration destination. Profile settings opens the existing owner-checked
editor. Local account persistence, credential validation, session expiry and
Super Admin/committee restrictions remain unchanged. Requirements: FR-S01,
FR-S03, FR-C01, FR-C03, FR-X01, NFR-02 and NFR-03.

## Local account persistence — 26 November 2026

This supersedes the memory-only account lifecycle below. AuthProvider now uses
`features/auth/localAuthStore.js`; `mockAuth.js` remains the isolated memory demo
engine and supplies shared registration validation.

- Versioned localStorage key `miu.demo-accounts.v1` holds accounts, password
  verifiers, registration countries and account audit records. Stable IDs survive
  refresh and closing/reopening the browser on the same origin/device.
- Password verifiers use Web Crypto PBKDF2/SHA-256, 100,000 iterations, a random
  16-byte salt and 32-byte result. Plaintext passwords and active sessions are not
  saved. Refresh requires sign-in again; logout does not delete accounts.
- Valid sign-in opens the student's/client's dashboard, `/admin`, or the matching
  committee route. Public signup remains Student/Client only. Only an active
  Super Admin may provision committees or suspend/restore non-admin accounts.
- Public registrations and provisioned accounts share the admin user directory.
  Provisioning/status changes and their actor/reason/before/after audit commit
  together. Countries and their existing audit records also persist locally.
- Fictional seed accounts use `<fixture ID>@example.test` and the published demo
  password `MiuDemo2026!` until reset. Example: `admin_001@example.test`.
  Login lists the admin/committee demo identities. These are public demo values.
- Google remains a fictional completion preview with no OAuth or password.
  Existing preview accounts can use the disclosed demo reset form to set a local
  password. Recovery still checks no email ownership or reset token; replacement
  verifiers persist. This is not production authentication or authorization.
- Storage failure prevents success feedback. Corrupt account data is not silently
  overwritten. A concurrent snapshot change is rejected so the action can be retried.
  Clearing site data deletes local accounts; private browsing and changing
  browser/device/origin do not guarantee access to the same data.

Public profile shells are reconstructed from saved public account fields. Profile
edits and portfolio overrides use localStorage with one-time migration from
available legacy sessionStorage data. Credentials/private registration fields
are never published. Unsaved onboarding drafts remain memory-only; no resume,
identity document or biometric contents are persisted.

Requirements: FR-S01, FR-S03, FR-C01, FR-C03, FR-A01, FR-A03–FR-A05, FR-A09,
committee sign-in requirements, BR-03–BR-05 and BR-12. No backend/dependency or
production authentication was added. Committee workflows remain placeholders.
Browser storage is editable and provides no server-enforced security.

Verification for this increment: all 376 tests passed, as did ESLint and the
production build. Build still reports the existing large-chunk advisory. New
store tests cover reload, duplicate/wrong-password rejection, all five committee
roles, admin directory/status/audit integration, recovery, blocked/corrupt/full
storage, profile reconstruction and legacy migration. Render/localization checks
cover labels and persistence disclosures. Live browser/mobile checks were not run.

### Post-registration profile setup — 24 November 2026

Next from `/profile/setup` now opens the student-only `/profile/setup/work` step
after a manual choice or valid resume/LinkedIn file selection. The new page follows
the supplied work-category reference with MIU branding, progress, an
introduction, a category card, shared Dropdown and Back/Next controls. Categories
use the twelve onboarding fields from the approved reference: Accounting & Consulting,
Admin Support, Customer Service, Data Science & Analytics, Design & Creative,
Engineering & Architecture, IT & Networking, Legal, Sales & Marketing, Translation,
Web, Mobile & Software Dev, and Writing. Existing design, development and writing
IDs remain stable; this onboarding list does not change marketplace filters.
The dropdown focuses a search input when opened and filters English or translated
labels without changing the selected category. Search resets when reopened;
unmatched searches show a recovery message. Its options scroll below the search.
The category field and its label are centered with a maximum width of 560px,
shrinking to the available content width on smaller screens.
Next requires a listed category;
it saves the selection to the existing session draft and opens `/profile/edit`.
The selected category initializes an empty student headline, which remains editable;
existing saved headlines are preserved. No account role or verification changes.
Back returns to the start with the method/file intact. Category and per-step scroll
positions persist in memory for the active session. A direct work-step visit
without a completed start returns to `/profile/setup`. Onboarding now describes
four stages: Get started, Type of work, Profile details and View your profile.
Both setup pages use the same header and numbered progress component. The red
active ring marks 1 on the method page and moves to 2 on Type of work; Back marks
1 again. Earlier steps remain filled crimson and their connecting segments turn
crimson up to the current step, forming a continuous sequence. Future steps and
connectors stay neutral. Logical positioning preserves this sequence in RTL.
The separate work-step progress bar is removed.
Type of work uses the same full-width framed panel as the first step, with a
crimson side border, tinted icon/title header and Step 2 of 4 badge. Introduction,
category form and Back/Next footer sit inside this single frame. Its overflow
remains visible so the shared category dropdown is not clipped by the card.
Related requirement: FR-S03. No automatic job matching or profile publication is
performed by choosing a category. Browser/real-device acceptance remains separate
from draft, role, category-validation and rendered-screen checks.

Interface copy follows the latest site-wide editorial wording in
`i18n/productCopy.js`: the footer describes progress/session lifetime
without development labels. Resume guidance explains that the file stays on the
device and profile details are entered on the next page. Capabilities and
student-only access are unchanged.
The section subtitle and the separate resume/manual-entry note are omitted at
the user's request.
Method cards omit the Ready to start tag. LinkedIn opens file selection rather
than an external account connection.

The latest sizing adjustment uses a compact 1000px container, 40px progress
circles and 16px method titles. The latest header follows the Admission reference:
“Let's build your profile” is a bold, centered title (20–24px), immediately followed
by “Please complete all required fields carefully.” in muted text (13–15px).
The logo link has no bottom margin or inline baseline gap; the title has no top margin.
The decorative tagline remains removed.
Header padding and the gap before progress are reduced. Header, card and footer
spacing is reduced while primary controls retain a 44px minimum height. Mobile
cards still stack and footer actions can wrap. The production build passed;
this presentation adjustment has not been visually verified in a live browser.

Successful student email and fictional Google-preview registration opens the
student-only `/profile/setup` page. Client registration opens `/`; clients and
all other roles are denied direct access to `/profile/setup`. This supersedes the
earlier shared registration redirect. Login continues to open `/`.
The MIU Admission-inspired introduction shows numbered
progress and three profile-building cards. Manual selection enables Next to the
existing owner-only `/profile/edit` form. Selecting Upload your resume reveals a
keyboard-accessible picker/drop zone beneath the method cards, matching the supplied
reference. It accepts one nonempty PDF, DOC or DOCX up to 5MB, shows its filename,
supports replacement/removal and reports recoverable validation errors. Only
filename/size metadata lives in component state; contents are never read, sent or
stored. Next requires a valid selection and opens the existing editor, with an
explicit notice to complete details manually. Selecting Import from LinkedIn
shows Upload LinkedIn profile, instructions to save the profile as PDF, and the
same drop zone restricted to a nonempty PDF up to 5MB. This is manual file
selection; LinkedIn account connection and automatic extraction remain planned.
Both file methods retain only filename/size metadata, and switching methods
clears the previous selection.

At widths up to 700px, selecting either file method opens a bottom sheet instead
of the inline drop zone. The sheet reuses shared Modal for focus containment,
Escape/backdrop/close-button dismissal, focus return and background scroll locking.
It shows the matching title, instructions and file limits above Choose a file.
A valid file closes the sheet and leaves its filename/Change file control on the
page; invalid files retain the sheet with a specific error. The selected card can
be tapped again to reopen it. Dismissing the sheet with its close button, backdrop
or Escape clears the active file method, filename and validation message.
Cancelling only the native file picker keeps the sheet and current selection.
The page does not show an extra Choose a file link below the method cards; that
control appears only inside the sheet. A selected filename retains Change file.
Desktop keeps the inline drag/drop presentation. The sheet fits its content with
a dynamic viewport height cap and safe-area padding; viewport-fit=cover enables device insets without
disabling zoom. Validation and student-only access remain unchanged. Shared modal
and compact-uploader markup are covered automatically; phone-based interaction,
native file picker and safe-area review still require real-device acceptance.

Returning to `/profile/setup` within the same active student session restores the
chosen method, resume filename/size, validation feedback and scroll position.
Switching browser tabs does not reset the page or refocus its heading. A
session-keyed in-memory draft preserves this state across route unmounts without
browser storage or file contents. New logins, other accounts and refresh do not
inherit it; authentication remains memory-only. Scroll restoration runs after
the restored content is laid out. Automated draft tests cover isolation,
restoration and metadata sanitization; live browser acceptance remains pending.

Do this
later returns to `/`. Language/theme controls are omitted from this focused setup
header at the user's request; the page inherits the current app preferences.
The shell includes keyboard focus
and responsive card stacking; it excludes workspace navigation.

Student/client registration initializes an empty memory-only public profile shell
using only ID, display name and role. The editor and role-specific public lookups
consume it alongside existing fixtures. No verified badge, skills, reviews, jobs
or portfolio are invented. Saving uses the existing allowlisted owner-checked
editor and opens the matching public profile. Unique registration IDs prevent a
fresh account from inheriting prior sessionStorage edits. Refresh clears accounts,
sessions and new profile shells; the existing profile-edit sessionStorage behavior
remains disclosed. No credentials or private registration fields are published.

Related requirements: FR-V03, FR-S01, FR-S03, FR-C01, FR-C03, NFR-02/NFR-03.
Automated coverage checks profile creation/resolution, editor rendering, default
selection, planned imports, ID isolation and permissions. Live setup, keyboard and
mobile acceptance remain pending: the current dev server timed out in preview and
desktop Chrome. This is frontend demonstration work, not production onboarding.

### Google sign-up completion preview — 19 November 2026

The registration Google button now opens `/register?role=student&method=google` or the corresponding client query on the existing route. The website-styled completion card shows a fictional role-specific identity, Country, optional email preference, required unchecked agreement with the existing policy links, Create my account, Use email instead and Sign in. Keyboard entry focuses its heading; role selection and the admin-managed country list are preserved. The regular email form and Google sign-in notice retain their existing behavior.

This is explicitly a Phase 1 preview, without Google OAuth, network calls, tokens, real identity selection or email delivery. `registerGoogle()` derives its identity from fixed fictional profiles, validates public role/country/consent and duplicate emails, and creates an active, pending-verification memory-only account through the existing store and provider. It starts a session and opens `/`, as email registration does. It sets no password, and supplied identity/status/credential overrides are ignored; ordinary email registration still requires its password. Repeat creation of the preview identity shows a recoverable form message. Refresh discards the account. The account emails do not establish Google ownership or MIU affiliation. Screenshot identities are not copied.

Related requirements: FR-V03, FR-S01, FR-C01, NFR-02/NFR-03. Policy approval and Arabic translation approval remain open. Browser focus, click-through and responsive visual acceptance remain pending. This supersedes the earlier sign-up-button-notice description below; Google sign-in remains unavailable.

Verification: production build and ESLint passed, along with all 30 tests across `googleRegistration.test.js`, `session.test.js` and `routeRendering.test.js`. Coverage includes country/consent validation, duplicate rejection, role restrictions, fixed fictional identities, no generated password or session secrets, memory reset, both completion screens and the existing email-registration/login/recovery regressions. Browser interaction and visual checks were not run.

## 1. Purpose

Manage the intended account access experience for students, clients, Super Admin, and committee members.

**SRS references:** FR-S01, FR-C01, FR-A01, FR-VC01, FR-MO01, FR-FC01, FR-SD01, FR-AQ01.

## 2. Supported Roles

- Student Freelancer
- Client
- Super Admin
- Verification Committee
- Marketplace Operations Committee
- Finance Committee
- Support and Disputes Committee
- AI and Quality Committee

Visitors can browse public content without logging in.

## 3. Public Registration

Public registration must offer:
- Student account
- Client account

Registration should collect the approved required information and validate the submitted fields.

There must be no public committee registration option.

## 4. Login

The login interface should:
1. Accept authorized credentials.
2. Validate required fields.
3. Show understandable failure messages.
4. Identify the active user role.
5. Navigate to the appropriate dashboard.

Phase 1 simulates these operations with mock accounts.

## 5. Password Recovery

Planned flow:
1. User selects Forgot Password.
2. User submits an account email.
3. The system initiates a password reset process.
4. User follows a secure reset link in a later production system.
5. New password is validated.
6. User receives confirmation.

Phase 1 displays simulated results without sending real reset emails.

## 6. Committee Accounts

Committee accounts are created only by Super Admin.

Recommended provisioning process:
1. Super Admin creates the account.
2. Super Admin assigns a committee role.
3. A secure invitation is issued.
4. Member activates the account and sets a password.
5. Member logs in.
6. Member accesses only the assigned committee dashboard.

The invitation mechanism is a proposed security design, not an approved implementation detail.

## 7. Account States

Relevant concepts:
- Pending Verification
- Approved
- Rejected
- Active
- Suspended
- Deactivated

Verification and account-access states should be distinct where necessary.

## 8. Phase 1 Mock Behavior

The frontend may provide:
- Demo account selection
- Simulated login
- Role-aware navigation
- Mock session state
- Access-denied page
- Mock password reset success
- Account-status messages

Never use real passwords or real identity documents as demo data.

### Task 01 routing/session foundation

Implemented scope (22 October 2026):

- `frontend/src/features/auth/session.js` defines the JSDoc `MockUser`/`MockSession` contracts, role vocabulary, public registration roles, session reducer and route access helper. It is separate from Member 2's marketplace contracts.
- `AuthProvider` is the sole session source. `useAuth()` exposes `session`, `startDemoSession(userId)`, `logout()` and `expireSession()`. Role access is derived from `session.user.role`; there is no separate role provider.
- Sessions are memory-only and reset on refresh. Explicit expiry clears the user. No credentials, tokens, storage or automatic expiry timers are involved.
- Account access uses `active`, `suspended`, `deactivated`; verification status remains separate and does not gate routes in this task. These are demo contracts, not approved production transition policies.
- Fictional account fixtures preserve marketplace participant IDs and names. Committee fixtures represent provisioned demo accounts, not registration options. Public registration roles are only `student` and `client`.
- Protected routes check active account status and allowed roles, including distinct access for each committee. Unknown roles and inactive accounts are denied. Ownership checks are deferred until the corresponding feature routes are integrated.
- Minimal layout outlets, role-filtered demo links and routing feedback are present. Login, registration, reset and verification screens remain placeholders; no complete authentication requirement is claimed.

Role values are `student`, `client`, `super_admin`, `verification_committee`, `marketplace_operations_committee`, `finance_committee`, `support_disputes_committee`, and `ai_quality_committee`. Session states are `anonymous`, `authenticated`, and `expired`, with `user: null` outside an authenticated session. Verification values are `pending`, `approved`, `rejected`, `resubmission_requested`, and `escalated`.

Contract tests live in `frontend/src/tests/session.test.js` and `routeAccess.test.js`. Run them alongside the existing marketplace tests using the command in the frontend README.

### Task 02 mock authentication

Email validation update (24 October 2026): the shared authentication validator requires at least two letters after the final domain dot. Registration, login, forgot-password and reset-password reject addresses such as `svvvvvvvv@miu.c` while accepting suffixes such as `.co`, `.com` and `.edu.eg`. This validates syntax only, without checking mailbox ownership or domain availability.

The five authentication routes render frontend demonstrations. The Student and Client registration forms collect first name, last name, email, password, country, optional email preference, and required prototype agreement. Password fields support show and hide controls. The store requires a valid email, at least eight password characters including a letter and a number, case-insensitive email uniqueness, a country from the current list, and explicit agreement. It also rejects privileged or unknown roles independently of the form controls (FR-V03, FR-S01, FR-C01).

Egypt is selected by default. The Super Admin can add options for the current app session through Registration settings. The email preference defaults to checked. The agreement starts unchecked and links to the existing public Terms and Privacy placeholders, including the User Agreement section under Terms. The checkbox demonstrates validation while policy approval remains open under OD-13. Sign-up and sign-in show Google buttons that explain the Phase 1 limitation. The preview sends no email and performs no Google authentication.

Sign-up and sign-in use a compact header with the home logo. The Student/Client account-type dropdown appears only on the registration forms. Sign-in uses the same wide card presentation as sign-up and accepts credentials for all active account roles. Its role URL only preselects the destination of the Create an account link. The country dropdown searches the available labels, including translated labels, while registration validates against the current list.

The sign-up card pairs first and last name on wider screens and stacks all fields on narrow screens. Password follows email in a separate full-width row. Dividers separate the consent controls and Google preview from the account fields and primary action.

Student sign-up labels the field University Email and requires the exact `@miuegypt.edu.eg` domain, regardless of case. Client sign-up and the existing sign-in and recovery paths use general email validation. The prototype checks syntax and domain only.

`createMockAuthStore()` in `frontend/src/features/auth/mockAuth.js` creates one private account/password store per `AuthProvider` mount. `useAuth()` additionally exposes `register(values)`, `login(values)`, `forgotPassword(email)` and `resetPassword(values)`, returning `{ ok, errors?, message?, user? }`. There is no second provider or session source. Registration creates an active, pending-verification account and immediately starts its session without approving identity. Successful registration and login both open `/`, including when login has a prior return destination. Failed login clears a previous session. Logout and explicit expiry still clear only the session, so registered accounts remain usable until refresh.

Fixture IDs and marketplace participant names remain unchanged; provisioned staff display names now omit the "Demo" prefix. At runtime each fixture reserves the fictional address `<id>@example.test` (for example `student_001@example.test`) and initially has no password. The explicitly insecure prototype reset form can set an in-memory password for an active fixture at that address. Neither registration nor reset provisions committee accounts. Inactive accounts cannot reset passwords or authenticate. The temporary session selector is no longer rendered in the public/authentication layout; its source and provider methods remain available for later prototype tooling.

Forgot-password validates syntax and returns a simulated response for both known and unknown emails; no email is sent. Reset-password checks email, the agreed password rules and confirmation, then changes only an existing active in-memory account. **It checks no secure token or email ownership.** This is an intentionally labeled recovery demonstration, not production recovery. Passwords live only in the private mock store; they are not production-hashed, committed as fixtures, logged, placed in sessions, URLs or browser storage. Form password values are cleared after submission. Refresh/provider remount discards new accounts and password changes. Do not use real credentials.

Session records use an explicit field allowlist (`id`, `displayName`, `role`, `accountStatus`, `verificationStatus`). Account activity and verification remain separate; verification gating and automatic expiry timing remain deferred. No backend, notification service or persistent storage is introduced. Tests in `session.test.js` cover validation/account flows and safe navigation; `routeRendering.test.js` covers the five pages and retains the public catalogue regression. Browser interaction, responsive and accessibility verification must be recorded separately from these model/markup tests.

### Public navigation and onboarding update

Sign out in the public header or workspace account menu clears the active session and replaces the current history entry with the public homepage (`/`). Protected routes continue to require an active session.

24 October 2026: successful sign-up signs in automatically; both sign-up and sign-in navigate to the landing page. The shared landing/public header offers My workspace and Sign out for active sessions. Public and application layouts no longer mount session selectors, expiry simulators or demo route lists. Application pages reuse the public shell; route access checks remain in place. Existing prototype disclosures and memory-only account/session limitations remain applicable (FR-V03, FR-S01, FR-C01).

The public/authentication shell uses a shared header with Hire Talent and Find Work dropdowns, How it works, Sign In (`/login`) and Sign Up (`/register`). The dropdowns retain project/service discovery and student/client registration links. Temporary route lists and session controls are not rendered. Signed-in users retain a logout action below the header. The standalone marketplace routes retain their existing presentation.

`/register` opens Student/Client role cards. Their links open `/register?role=student` and `/register?role=client`; unknown/privileged role parameters return to selection. The form is bound to the selected public role, while the store retains independent role validation. `/register/role` remains a compatible selection URL. The Forgot Password? link sits directly below the login submit button. A syntactically valid forgot-password submission navigates to `/reset-password`, which explains that no email or secure token was issued. Email and password values are not placed in navigation state. The reset page still validates the existing in-memory account.

The Figma-based landing page is now rendered at `/` (23 October 2026). It reuses this public header and the existing session/logout behavior without changing authentication. Its Post a Job entry opens `/register?role=client`; it does not bypass role checks or implement project publication. See [Landing Page](LANDING_PAGE.md).

### Registration role card presentation

The `/register` and `/register/role` selection screens use concise copy and centered Student/Client cards with soft shadows (23 October 2026). Cards sit beside each other above 480px and stack on smaller screens. Each card has a rotating red perimeter light on hover or keyboard focus, a visible focus outline, and a static effect when reduced motion is requested. A short prototype label preserves Phase 1 transparency. Role links and registration validation retain the existing FR-V03, FR-S01 and FR-C01 behavior; no session or route contracts change.

### Authentication form presentation update — 23 October 2026

Sign-in, student/client sign-up and recovery forms share a centered card with soft shadows, rounded 15px input/button corners, concise labels and visible keyboard/error states. Required fields, autocomplete, password validation, disabled submission and error associations are retained. A single short footer identifies the frontend as a prototype and explains refresh resets and test-only details. Recovery retains explicit no-email/no-token and unchecked-ownership disclosures. Repeated explanatory copy is removed. User-facing "demo" wording is replaced across the application, including feedback, account labels and accessible search names; internal session APIs and account IDs are unchanged. Related requirements: FR-V03, FR-S01, FR-C01, NFR-02 and NFR-03. Live browser visual checks remain pending.

### Existing Super Admin demo login

`admin_001` already exists with role `super_admin`; Admin is deliberately not a
public registration option. Do not register a duplicate or change a student/client
role to gain access. Its fictional email is `admin_001@example.test`.

There is **no configured initial password**. In one running prototype session:

1. Open `/reset-password` and enter `admin_001@example.test`.
2. Choose a disposable test password with at least eight characters, a letter and
   a number, repeat it, and submit. No email or secure token is involved.
3. Follow **Back to sign in**, log in at `/login` using that email and the password
   just chosen, then use **My workspace** to navigate internally to `/admin`.
   Login itself opens the landing page; typing a URL with a full reload clears
   this memory-only setup.
4. Refresh discards the password and session; repeat setup afterward.

`/admin` is the protected dashboard and rejects ordinary student/client, inactive,
anonymous and expired sessions. `/SuperAdmin` is a separate public fictional
preview and does not demonstrate authenticated Admin access. No fixed password,
new privileged account or new authentication bypass is introduced. This entire
mock reset/authentication mechanism is not suitable for production deployment.
The model and SSR regression is `frontend/src/tests/demoAdminAccess.test.js`;
interactive browser acceptance remains separate.

## 9. Production Security Requirements

Future implementation must provide:
- Secure password hashing
- Server-side sessions or approved token strategy
- Server-side role authorization
- Password reset token expiration
- Secure account recovery
- Login abuse protection
- Administrative account provisioning
- Appropriate session invalidation

## 10. Screens

- Login
- Registration
- Role selection
- Forgot password
- Reset password
- Account verification status
- Access denied
- Session expired
- Account settings

## Related Documents

- [SRS](../01-PROJECT/SRS.md)
- [Roles and Permissions](../02-REQUIREMENTS/USER_ROLES_AND_PERMISSIONS.md)
- [Verification](VERIFICATION.md)

Student and client email registration require password confirmation. Both values must match before the demo creates an account. The Google signup preview uses its existing passwordless flow.
