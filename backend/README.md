# MIU Backend

Current auth limits use shared PostgreSQL storage, rolling windows, private HMAC
identifiers and explicit trusted-proxy configuration. See
[Authentication Security Policy](../AUTHENTICATION_SECURITY_POLICY.md) for exact
quotas, required AUTH_RATE_LIMIT_SECRET, tests and the user's button behavior.
This supersedes historical in-memory/10-login-request defaults below. Apply
migrations/regenerate Prisma and restart the backend when updating.

Phase 2 Express application with a shared Prisma Client, initial User migration
and email registration/Login APIs with database-backed HttpOnly cookie sessions.
Current-user session checks and Logout are implemented. Frontend email registration
is connected in Task 2 part 9; Login/session/Logout UI is connected in part 10.
Task 2 now also implements recovery, password/security settings, shared authorization,
audits, remote profile text editing/publication and a protected file reader interface.
See [Task 2 handover](../docs/07-HANDOVER/MEMBER1_BACKEND_TASK2.md) and
[Resend setup](../docs/05-DEVELOPMENT/RECOVERY_EMAIL_SETUP.md) for exact boundaries.
Other feature APIs remain pending. The website uses the configured Supabase runtime
database and does not require local PostgreSQL. Local `.env.test` is optional
isolated integration-test configuration, never the website's data source.

Task 2 part 1 adds database-independent registration validation under
`src/features/auth/registrationValidation.js`, with focused tests. This helper
does not itself create accounts. The Register API added in part 4 uses it. See the
[module status](../docs/06-MODULES/AUTHENTICATION.md#task-2-part-1--registration-validation-only).

Task 2 part 2 provides shared async `hashPassword` and `verifyPassword` helpers in
`src/features/auth/passwords.js`. They retain the existing salted scrypt seed
format, and seeding reuses the helper. All 19 unit/HTTP tests passed. Password
helpers do not create accounts, expose Login or change database records. See
[password helper details](../docs/06-MODULES/AUTHENTICATION.md#task-2-part-2--password-hashing-and-verification).

Task 2 part 3 adds `registerUser(values, prisma)` in
`src/features/auth/registerUser.js`. It validates input, normalizes email, rejects
duplicates (including unique-constraint conflicts), hashes the password and saves
an ACTIVE/PENDING Student or Client. Only safe own-account fields are returned.
The shared client is supplied by the caller; importing this service does not
connect to the database. The HTTP endpoint is added in part 4 and Login HTTP in
part 7. Frontend integration remains pending.
Integration checks exercise the service inside rolled-back local test transactions;
do not test registration writes against the shared Supabase database.

Task 2 part 4 exposes `POST /api/v1/auth/register` with JSON input. It returns 201
with safe account fields, 400 for validation, 409/EMAIL_IN_USE for duplicate email,
413 for bodies over 16 KiB, 415 for unsupported content/encoding and a generic 500
for operational failures. Registration does not create a session, return a token,
send email or establish verification. HTTP results use database role/status enums;
the frontend adapter is still pending. See the
[Register contract](../docs/04-ARCHITECTURE/API_CONTRACTS.md#implemented-email-registration).

`npm start` uses the configured database for valid registration requests. Importing
the app or requesting health does not initialize the database. `createApp` accepts
a `getPrisma` factory for isolated HTTP tests. Request/response bodies and raw
exceptions are not logged; errors are returned as sanitized JSON. The endpoint
accepts uncompressed UTF-8 JSON up to 16 KiB and sets `Cache-Control: no-store`.
Frontend integration and email verification remain separate work. Login/cookie
issuance and a single-process login limiter are implemented in part 7 below.

Task 2 part 5 provides `loginUser(values, prisma)` and `validateLogin(values)`.
Only email/password input is accepted. The email is normalized; the existing
password is checked exactly, without applying new-registration strength/domain
rules to already provisioned accounts. Missing/wrong/inactive accounts share a
generic failure; valid-format missing-account requests still perform scrypt work.
Active accounts return the shared safe own-account summary; verification status
is preserved. No session, token, cookie, HTTP Login endpoint or frontend change is
provided by this service. Database failures propagate to a future sanitized handler.

Task 2 part 6 adds internal session helpers in `src/features/auth/sessions.js`:
`createSession`, `getSessionUser`, `revokeSession`. Tokens are random 32-byte values;
only SHA-256 hashes are stored. Initial development policy: 8 hours absolute,
30 minutes idle. Resolution checks current account status and conditionally updates
activity; expired/revoked/inactive sessions cannot refresh. Creation must follow
successful credential verification. Raw tokens are reserved for future HttpOnly
cookies, never JSON responses, logs or browser storage.

Migration `20261217190000_add_sessions` was applied only to local
`miu_freelance_test`. Prisma generation/schema validation, all 39 unit/HTTP tests
and all 8 local database tests passed. Test account/session writes rolled back.
Part 7 subsequently applied it and the auth-table protection migrations to
Supabase. Local development was not migrated. On other intended deployments:

```powershell
npx prisma migrate deploy --config prisma7.config.ts
npm run db:generate
```

Part 7 adds Login HTTP/cookies and origin checks; part 8 adds session checks/Logout.
Applying authentication to other APIs, role/ownership authorization, security-change
invalidation, cleanup/retention and React integration remain later work.

Task 2 part 7 adds `POST /api/v1/auth/login`: 200 with safe user data and a fresh
HttpOnly/SameSite=Lax host-only cookie; 401 for missing/wrong/inactive credentials;
400 for field validation; 403 for rejected origins or non-HTTPS secure-mode requests;
429 with Retry-After for too many attempts. JSON/parser and sanitized 500 handling
match Register. No session token or hash is returned in JSON. New session issuance
and previous-cookie revocation run in one transaction. Wrong credential requests
revoke a valid-format previous cookie's session; handler failures clear the browser
cookie. Parser/origin/rate rejection does not execute credential/session operations.

Development uses `miu_session` on local HTTP. Production uses `__Host-miu_session`
with Secure, Path=/ and no Domain and requires HTTPS. The server defaults to no
trusted proxies; TLS proxy trust must be explicitly configured for the deployment,
never taken from arbitrary forwarded headers. `AUTH_ALLOWED_ORIGINS` is a comma-
separated list of exact allowed origins. Local defaults cover localhost/127.0.0.1
ports 5173/3099; production has no allowed browser origins by default. Auth POSTs
require JSON, reject unapproved Origin/cross-site Fetch Metadata, and set no-store.
Non-browser requests without Origin/Fetch Metadata remain supported. CORS/React
credentialed fetching is not connected yet.

Login is limited to 10 accepted JSON attempts per IP per 15 minutes in one process;
the bounded in-memory store resets on restart and is not a distributed deployment
limiter. It does not trust spoofed forwarded IPs under the default proxy settings.

Migrations `20261217190000_add_sessions`, `20261217200000_protect_auth_tables` and
`20261217201000_restrict_auth_table_grants` are applied on Supabase and local test
PostgreSQL. Existing applied migrations were not modified. User/Session have RLS
enabled, no client policies and no PUBLIC/anon/authenticated table privileges.
The trusted Prisma role must own the tables or have BYPASSRLS. Auth rows are accessed
through Express, not the Supabase browser Data API. A final remote read verified
both RLS flags, denied table privileges for both browser roles and successful
backend access; users=0 and sessions=0. No remote account/session test writes ran.

All 46 unit/HTTP tests and 10 local PostgreSQL tests passed. The new HTTP integration
checks real persisted Login cookies, rotation, rejection and rollback. Secure-cookie
tests simulate a specifically trusted local TLS proxy; no live browser acceptance
or deployed HTTPS environment has been verified in this step.

Task 2 part 8 adds `GET /api/v1/users/me` and `POST /api/v1/auth/logout` through
`sessionRoutes.js`. The shared `requireSession` middleware resolves a cookie and
attaches only the safe own-account summary to `req.auth.user`. Current user returns
200 with that summary, or uniform 401/UNAUTHENTICATED for missing, malformed,
expired, idle, revoked or inactive-account sessions. No query/body/bearer identity
is trusted. Valid session checks refresh activity, never absolute expiry.

Logout accepts an empty JSON object (or no body with JSON Content-Type), revokes
only the cookie session and clears the matching cookie. Missing/unknown/already
revoked sessions return the same 200 `{ ok: true }`; other sessions are preserved.
Nonempty/null/array bodies are rejected, as are untrusted origins and unsafe secure-
mode transports. Logout is POST only. Both routes return no-store and sanitized
errors. Storage failure clears the browser cookie but returns 500 without claiming
successful server-side revocation. No new schema or remote-data changes were needed.

All 54 unit/HTTP and 11 local PostgreSQL tests passed. The full cookie journey
verified Login → current user → Logout → 401, duplicate Logout, a separate retained
session and suspended-account rejection. All test writes rolled back. Browser and
React/CORS integration remain pending.

See the [Member 1 Task 1 review](../docs/07-HANDOVER/MEMBER1_BACKEND_TASK1.md)
for the current foundation checklist, executed checks and remaining boundaries.

## Local setup

From `backend/`, install the locked dependencies with `npm ci`, then run
`npm start`. The default URL is `http://localhost:3099`. An optional `PORT`
environment variable overrides port 3099. Stop the server with Ctrl+C.

Use `npm run dev` for automatic restarts through Node's built-in watch mode;
no global `nodemon` installation is required. Use a supported Node version for
the installed Prisma 7 dependencies (this workspace uses Node 24).

## Supabase connection preparation — 17 December 2026

Prisma 7.10 is already installed and initialized. Do not repeat `prisma init`
or replace the existing schema/generator with Prisma 6 examples. Prisma 7 reads
the CLI datasource URL from `prisma7.config.ts`, not `url`/`directUrl` fields in
`schema.prisma`. The CLI uses `DIRECT_URL` when present and otherwise falls back
to `DATABASE_URL`; the shared runtime client uses `DATABASE_URL` only.

The project-specific `.env.supabase.example` contains password placeholders for
the supplied Supabase endpoints. When ready to switch, retain the existing local
settings privately and put both Supabase values in `backend/.env`. Replace the
placeholder in both URLs with the URL-encoded database password. Keep SSL enabled
and never commit actual URLs containing passwords. `.env.local` is not loaded by
this backend. The subsequent verified remote connection is recorded below.

Before applying migrations, disable Supabase's Data API if accessing application
tables exclusively through Prisma, as recommended in the
[Supabase Prisma guide](https://supabase.com/docs/guides/database/prisma).
Then, from `backend/`, run each command separately:

```powershell
npx prisma validate --config prisma7.config.ts
npx prisma migrate deploy --config prisma7.config.ts
npm run db:generate
npm run db:check
npm start
```

Deploy applies existing migrations; it does not transfer local records. Local demo
seeding remains restricted to local databases. Database tests override both URLs
with the validated local test target so a remote `DIRECT_URL` cannot redirect
test migrations. Supabase Auth, Storage uploads and Realtime integration remain
separate work; this config does not connect frontend login to the database.
Optional Supabase agent skills are not required for this connection setup and
were not installed.

Configuration validation: all 5 backend unit tests passed and
`npx prisma validate --config prisma7.config.ts` passed. Remote migration deployment
was reported successful by the user. The runtime connection check subsequently
passed after the certificate fix below. Database integration tests were not rerun.

## Supabase TLS troubleshooting

If `db:check` reports P1011 and the underlying pg error is
`SELF_SIGNED_CERT_IN_CHAIN`, download the project's CA certificate from Supabase
Database Settings → SSL Configuration → Download certificate. Save it privately
as `backend/certs/supabase-ca.crt`. In the runtime `DATABASE_URL`, replace
`sslmode=require` with
`sslmode=verify-full&sslrootcert=certs/supabase-ca.crt`, keeping all other parameters.
Run `npm run db:check` from `backend/`; the relative certificate path is resolved
from the process working directory. Use an absolute path on deployment, or provide
the certificate at the same relative path. Do not disable certificate validation.
See [Supabase SSL guidance](https://supabase.com/docs/guides/platform/ssl-enforcement).

On 17 December 2026 the user reported successful remote migration deployment and
client generation. A subsequent read-only connection diagnostic reproduced
`SELF_SIGNED_CERT_IN_CHAIN`. The public CA was downloaded over verified HTTPS from
`https://supabase-downloads.s3-ap-southeast-1.amazonaws.com/prod/ssl/prod-ca-2021.crt`
and saved in the ignored certificate directory. Its subject is Supabase Root 2021
CA, expiry 26 April 2031, SHA-256 fingerprint
`807025AD50D4ED219D2C9C7D299C004F824EB00CF7F65AFEF607D07B72E6CAFA`.
The private runtime URL now uses `verify-full` and an absolute local CA path.
`npm run db:check` passed with User count 0 and no SSL warning. Certificate and
hostname validation remain enabled; no records were written or migrations rerun.
Other machines must supply their own certificate path when configuring `.env`.

## Health endpoint

`GET /api/v1/health` returns HTTP 200 with:

```json
{
  "status": "ok",
  "message": "MIU backend is running"
}
```

This public endpoint checks that the application responds. It does not check
PostgreSQL connectivity or indicate production readiness.

PowerShell manual check while the server is running:

```powershell
Invoke-RestMethod http://localhost:3099/api/v1/health
```

Run unit tests from `backend/` with `npm test`. These tests do not use PostgreSQL.
Separate database integration tests are available below. Full API tests remain
pending implementation of authentication and other feature endpoints.

## Separate test database

### Example GET route for Members 4 and 5

`src/app.js` contains the database-independent `/api/v1/health` GET handler.
`tests/health.test.js` demonstrates the matching real HTTP test using Node's
test runner, an ephemeral port and a server closed after the request. Run it
with `node --test tests/health.test.js` or as part of `npm test`.
Use these as the foundation example, not as a claim that Help or public profile
APIs already exist. Future feature handlers must validate inputs, return only
permitted public fields, and test unavailable/empty states as appropriate.

### Setup commands

Copy `.env.test.example` to `.env.test` and replace the placeholder password with
your local PostgreSQL password. `.env.test` is ignored by Git. Keep its variable
named `TEST_DATABASE_URL`; no development URL fallback is used.

From `backend/`:

```powershell
npm run db:generate
npm run test:db:setup
npm test
npm run test:db
```

`test:db:setup` creates `miu_freelance_test` if missing, using the configured local
PostgreSQL account, then applies the committed migrations with `migrate deploy`.
The account needs database creation permission for the initial setup, or the
database can be created beforehand in pgAdmin. Existing test databases are reused;
setup never drops or resets them and does not seed demo users.

`test:db` uses the explicit test URL in a child process, with NODE_ENV=test and
DATABASE_URL set before Prisma is imported. Both setup and tests reject remote
hosts, other database names (including `miu_freelance_dev`) and non-public schemas.
The test file also checks its target before importing the client. The development
`.env` remains unchanged.

Integration tests use unique fictional emails and rolled-back transactions.
They verify User creation/read, separate access/verification statuses and unique
email rejection. They perform no global deletes. On 17 December 2026, all 4 unit
tests and both integration tests passed. A final read-only isolation check found
3 development users and 0 test users.

## User schema and initial migration

`prisma/schema.prisma` defines `User` and its role, account-status and
verification-status enums. Migration `20261217150219_init_users` creates these
types, the `User` table and its unique email index. It was applied to the local
`miu_freelance_dev` database. A shared Prisma Client is available to backend
features. Development seed accounts are available as described below. Existing
frontend mock accounts remain until Register/Login are connected to APIs, as
agreed with the user on 17 December 2026.

After pulling the changes, copy `.env.example` to `.env` if needed, configure
your own local PostgreSQL credentials and create `miu_freelance_dev`. From
`backend/`, apply the committed migration and inspect its status:

```powershell
npx prisma migrate dev
npx prisma migrate status
```

Commit the migration directory, including `migration_lock.toml`. Do not edit an
applied migration; future schema changes require a new migration.

## Local development seed accounts

After migrations and client generation, run `npm run db:seed`. This creates only
three fictional users, not projects, orders or real identities:

| Role | Email | Account | Verification |
| --- | --- | --- | --- |
| Student | `seed.student@example.test` | ACTIVE | PENDING |
| Client | `seed.client@example.test` | ACTIVE | PENDING |
| Admin (Super Admin) | `seed.admin@example.test` | ACTIVE | APPROVED |

The development-only password is `MiuLocalDemo2026!`, a public fictional demo
value, not a real credential. Each stored password uses an independent 16-byte
random salt and Node's scrypt with N=131072, r=8, p=1 and a 64-byte key. Its
format is `scrypt$N$r$p$saltHex$keyHex`. The shared password verifier supports
this format; Login HTTP and cookie session checks now exist. Reserved `.test` emails assert no MIU
affiliation. Admin's approved status is explicitly seeded for development, not
a claim of actual identity verification. No agreement timestamp is fabricated.

Seeding refuses non-local databases, database names other than
`miu_freelance_dev`/`miu_freelance_test`, and non-development/test NODE_ENV values.
All three inserts use a transaction and fixed UUIDs. Reruns preserve existing
records, password hashes, verification decisions and account suspensions. A
conflicting email on another ID fails without promoting or overwriting accounts.

Verification on 17 December 2026: seed execution succeeded; repeated execution
kept the total at 3 and preserved existing records/hashes/statuses. Admin was
explicitly corrected from PENDING to APPROVED after the user's clarification;
future reruns do not reset statuses. All 3 focused automated tests passed.
Frontend mock accounts will be replaced during API integration; no frontend
fixtures have been deleted in this step.

## Shared Prisma Client

After installing dependencies and applying migrations, generate the client and
run the read-only database check from `backend/`:

```powershell
npm run db:generate
npm run db:check
```

The generator is `prisma-client-js`, supported by the installed Prisma 7, to
produce JavaScript for this CommonJS application without a TypeScript build.
Generated files in `src/generated/prisma/` are ignored by Git and must be
regenerated after pulling schema changes. Changing the generator does not change
the database schema or require another migration.

Features should require `src/config/prisma.js` rather than create their own
clients. It loads `backend/.env` independently of the working directory, honors
existing environment variables, and exports one cached client using the
PostgreSQL adapter. Callers that own a short-lived script must disconnect in
`finally`; request handlers must not disconnect the shared client per request.

`db:check` reads only the User count, prints no account details or credentials,
and disconnects afterward. It passed locally with a count of 0 on 17 December
2026. This is a manual integration check, not a full automated backend test suite.
The health endpoint remains independent of database availability.

The current backend roles are `STUDENT`, `CLIENT` and `ADMIN`. `ADMIN` means the
existing Super Admin; a future API adapter must map it to frontend `super_admin`
and map the other roles/statuses to the existing lowercase frontend values.
Committee roles are deferred. There is no default role; the registration service
must explicitly allow only Student and Client.

Names use the current registration fields `firstName` and `lastName`; derive
`displayName` when returning a safe account summary. Country is nullable to allow
privately provisioned staff accounts, but public registration must validate the
selected country. Email subscriptions default to false. `termsAcceptedAt` records
an actual agreement event only; it has no automatic timestamp default and does
not imply approved policy wording.

The future account service must trim/lowercase email before storage and lookup,
validate names and email, hash passwords before assigning `passwordHash`, and
exclude that field from responses/logs. The unique email constraint alone does
not provide case-insensitive email validation. Account access and verification
are separate; default active/pending values grant no marketplace eligibility by
themselves. Public writes must not accept role or status overrides.

Validate the definition without creating database tables:

```powershell
npx prisma validate
```
