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

If the runtime pooler is unreachable but the configured direct connection
passes the database check, local development can set
`DATABASE_RUNTIME_USE_DIRECT=true` and `DATABASE_CONNECT_TIMEOUT_MS=20000`
in the ignored backend environment file. The default runtime connection
continues to use `DATABASE_URL`.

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

## Marketplace taxonomy (categories and skills)

Branch `feat/m2-taxonomy-api` adds the `Category` and `Skill` models, migration
`20261218090000_add_taxonomy` and two public, read-only endpoints (SRS FR-V02,
FR-S04, FR-C04, FR-C07):

| Endpoint | Response |
| --- | --- |
| `GET /api/v1/categories` | `{ "data": [{ "id": "web_development", "label": "Web Development" }] }` |
| `GET /api/v1/skills` | `{ "data": [{ "id": "react", "label": "React" }] }` |

IDs are stable lowercase slugs identical to the frontend fixtures, so listings can
reference them directly. Items are sorted by label. `npm run db:seed` also ensures
the initial taxonomy (`prisma/taxonomy.js`) idempotently, without deleting rows.
The migration SQL was generated offline with `prisma migrate diff`.

**Verified:** `prisma validate`, client generation and 13 database-free unit tests
(service, routes, error handling, ID format). **Unverified until a real database is
available:** applying the migration, the seed step and live `GET` responses.

## Client projects API

Branch `feat/m2-projects-api` adds the `Project` model, `ProjectStatus` enum and
migration `20261218100000_add_projects` (SRS FR-C04, FR-V01, FR-V02, FR-S04):

| Endpoint | Access | Purpose |
| --- | --- | --- |
| `GET /api/v1/projects` | Public | Open projects. Query: `q`, `category`, `skill`, `budgetMin`, `budgetMax` (EGP), `sort` (`newest`, `budget_asc`, `budget_desc`), `page`, `pageSize` (max 50, default 12). |
| `GET /api/v1/projects/:id` | Public | Any published project. Drafts are visible only to their owner (others get 404). |
| `GET /api/v1/projects/mine` | Client | Own projects including drafts. Optional `status`. |
| `POST /api/v1/projects` | Client | Save a draft; partial briefs are allowed. |
| `PATCH /api/v1/projects/:id` | Owner | Edit a draft or open project. An open project must stay complete. |
| `POST /api/v1/projects/:id/publish` | Owner | Publish a complete draft. Repeating the call is safe. |

Rules enforced in the service: ownership and status come from the session, never
the request body; other clients' projects return the same 404 as missing ones;
the deadline must be after today in Cairo time; category and skill IDs must exist
in the taxonomy. Public responses never include the client's ID.

**Authorization contract.** Protected routes read `req.user = { id, role,
accountStatus, verificationStatus }` (Prisma enum values). The accounts module must
set it from a validated session. Until then nothing sets `req.user`, so protected
routes return 401. Helpers: `src/middleware/authorize.js`.

**Money.** The budget is stored as integer piastres (`budgetPiastres`) and exposed as
`budgetEGP` with at most two decimals, via `src/shared/money.js`. Integer piastres
remain a proposal pending team approval.

**Not included yet (deliberately):**
- Close and cancel. They need proposal and order commitment checks (FR-C04: never
  silently cancel an accepted or funded order), so they arrive with the proposals
  and orders branches.
- A verification gate for publishing (undecided; the Phase 1 demo required approved
  verification for every client).
- Public client name or profile (belongs to the profiles module).
- Statuses `UNDER_REVIEW` and `SELECTED` exist in the enum but are set by later modules.

**Verified:** `prisma validate`, client generation and 35 database-free unit tests
(a fake data layer plus HTTP access-control checks). **Unverified until a real
database is available:** applying the migration, real filter/sort/pagination queries,
the `update` guard on `{ id, clientId, status }` under concurrent requests, and live
endpoints.

## Proposals API

Branch `feat/m2-proposals-api` adds the `Proposal` model, `ProposalStatus` enum and
migration `20261218110000_add_proposals` (SRS FR-S05, FR-S06, FR-C05):

| Endpoint | Access | Purpose |
| --- | --- | --- |
| `POST /api/v1/projects/:id/proposals` | Student | Submit `priceEGP`, `deliveryDays`, `coverMessage`. Returns 201, or 200 with the existing record when repeated. |
| `GET /api/v1/proposals/mine` | Student | Own proposals with a project summary. Query: `q`, `status`, `page`, `pageSize`. |
| `PATCH /api/v1/proposals/:id` | Owner student | Change price, days or message while `SUBMITTED`/`SHORTLISTED` on an open project. |
| `POST /api/v1/proposals/:id/withdraw` | Owner student | Withdraw (repeat is safe). |
| `GET /api/v1/projects/:id/proposals` | Owning client | Review proposals. Query: `q`, `status`, `sort` (`newest`, `price_asc`, `delivery_asc`), `page`, `pageSize`. Includes the student's id and display name only. |
| `POST /api/v1/proposals/:id/shortlist`, `/unshortlist`, `/reject` | Owning client | Decisions on an open project. Repeating the same action is safe. |

Rules: one proposal per student and project (database unique constraint; a repeated
or concurrent submission returns the existing record, even a withdrawn one, which is
never silently revived). Student, project and status come from the session and URL,
never from the body. Other users' proposals return the same 404 as missing ones. All
state changes are status-guarded writes, so a concurrent change gives 409 instead of
overwriting. The proposals module reads projects only through the projects service
(`getProjectState`, `findSummaries`).

**Not included (deliberately):**
- **Acceptance.** It must create exactly one order atomically, so it ships with the
  orders module (`feat/m2-orders-core-api`). `ACCEPTED` is never set here.
- **Project close and cancel.** They need the order and accepted-proposal commitment
  checks, so they also ship with the orders module.
- **Attachments.** File handling belongs to the files module (M1).
- **A budget ceiling.** Out-of-budget handling is undecided (OD-08).
- **A verification gate.** The eligibility policy is a single injected function that
  currently allows any active student (BR-06 versus the undecided gates).
- **Proposal limits** per student or project (undecided).

`src/modules/proposals/index.js` contains a temporary adapter that reads only first
and last name for the client's review list; replace it with the accounts module's
users service when it exists.

**Verified:** `prisma validate`, client generation and 60 database-free unit tests.
**Unverified until a real database is available:** applying the migration, the unique
constraint and race behavior, real query semantics and live endpoints.

## Student services API

Branch `feat/m2-services-api` adds `Service`, `ServicePackage` and `ServiceExtra`,
the `ServiceStatus` enum and migration `20261218120000_add_services` (SRS FR-S07,
FR-V01, FR-V02, FR-C07):

| Endpoint | Access | Purpose |
| --- | --- | --- |
| `GET /api/v1/services` | Public | Published services. Query: `q`, `category`, `skill`, `priceMin`, `priceMax` (EGP, on the starting price), `sort` (`newest`, `price_asc`, `price_desc`, `delivery_asc`), `page`, `pageSize`. |
| `GET /api/v1/services/:id` | Public | A published service with packages and extras. Owners can also open their drafts and paused listings; everyone else gets 404. |
| `GET /api/v1/services/mine` | Student | Own listings in every status. Optional `status`. |
| `POST /api/v1/services` | Student | Save a draft. Packages and extras may be supplied, but each row must be complete. |
| `PATCH /api/v1/services/:id` | Owner | Edit. A supplied `packages` or `extras` list replaces the whole list. A published listing must stay complete. |
| `POST /api/v1/services/:id/publish` | Owner | Publish a complete draft or resume a paused one (repeat is safe). |
| `POST /api/v1/services/:id/pause` | Owner | Hide a published listing (repeat is safe). |

Rules: ownership and status come from the session, never the body. Other students'
listings return the same 404 as missing ones. Rows sent with an `id` keep their
identity (a foreign id is a 400); rows without an `id` are created; omitted rows are
**archived, not deleted**, so later orders and quotes can reference the exact terms
they came from. The starting package is the cheapest active package (ties: fewer
days, then first listed); its price and delivery are stored on the service so
catalogue filters and sorting run in the database. Prices are stored as integer
piastres (a proposal pending approval) and exposed as EGP. The public response shows
`providerId` (the student's user ID) so clients can reach the student's public
profile; no other account data is exposed.

**Not included (deliberately):**
- **Removing a listing.** FR-S07 allows removal only of an uncommitted listing, so it
  ships with the orders module that can prove no order references the service.
- **Blocking edits when orders exist.** Orders will store a snapshot of the agreed
  terms, so listing edits cannot change them; the demo's extra edit block is not
  replicated.
- **Quotes and stale-selection checks** (`feat/m2-quotes-api`).
- **Portfolio links.** Portfolio belongs to the profiles module (M1).
- **A verification gate for publishing.** One injected function currently allows any
  active student (BR-06 versus the undecided gates).
- **Package rules.** Only technical bounds apply (at most 20 packages and 50 extras,
  text lengths from the frontend); names, tiers and pricing rules are undecided (OD-09).

**Verified:** `prisma validate`, client generation and 82 database-free unit tests.
**Unverified until a real database is available:** applying the migration, real
transaction rollback on a failed edit (the fake does not roll back), real filter, sort
and pagination queries, and live endpoints.

## Dashboard API (M3) — 18 December 2026

Read-only summaries, mounted in `src/modules/dashboard`. Roles use the session
`req.user` contract; until the accounts module sets it, every route answers 401.

| Route | Role | Content |
| --- | --- | --- |
| `GET /api/v1/client/dashboard` | Client | Own projects by status, proposals received by status, 5 recent projects |
| `GET /api/v1/student/dashboard` | Student | Own proposals and services by status, 5 recent proposals |
| `GET /api/v1/admin/dashboard` | Super Admin | Aggregate counts of users (role, account, verification), projects, proposals, services |

Client and student data is always filtered by the session user id, never by a
request parameter. Every status is returned (0 when empty). Money is EGP, converted
from piastres at the boundary. No committee dashboard endpoints exist, by design.

Super Admin only (403 for every other role, 401 for visitors):

| Route | Purpose |
| --- | --- |
| `GET /api/v1/admin/committee-accounts` | List with `committee`, `status`, `page`, `pageSize` filters |
| `POST /api/v1/admin/committee-accounts` | Create a committee user + account (the only way to create one) |
| `PATCH /api/v1/admin/committee-accounts/:id` | Suspend/reactivate or change committee; a `reason` is required |
| `GET /api/v1/admin/audit-events` | Search by `actorId`, `action`, `targetType`, `targetId`, `from`, `to` |

Each change and its audit event are written in one transaction. Created committee
accounts have no usable password until an activation flow exists, so they cannot
sign in yet.

Not implemented yet, listed in each response's `pending` array instead of returning
invented numbers: `orders` (M2 owns the order lifecycle). Payments, earnings and escrow
now come from the ledger described below.

### Pending sync with M1/M2

New migration `20261218130000_add_committee_accounts_and_audit` adds placeholders marked
`TODO: sync with M1`: the `COMMITTEE` value in `Role`, `CommitteeAccount`,
`AuditEvent`, and `src/modules/audit` (a minimal audit writer). M1 should replace or
adopt these, and provide the committee activation/password flow. No order tables were
added; M2 owns orders and payments are the next M3 task.

Verification: `npm test` passed all 104 unit tests, including role-access,
own-records-only, rollback and audit tests with an in-memory Prisma stand-in. The new
migration SQL was generated with `prisma migrate diff` but was **not applied** to a
database, so real SQL, persistence after restart and the frontend connection are untested.

## Payments and escrow API (M3) — 18 December 2026

**Sandbox only.** A test provider chooses the outcome; no money moves and no card data
exists. Every payment, transaction and escrow response carries `simulated: true`.
Amounts are integer piastres in the database and EGP in the API.

| Route | Role | Purpose |
| --- | --- | --- |
| `POST /api/v1/payments/checkout` | Client | Pay an order. Needs an `Idempotency-Key` header and `orderId`; optional `amountEGP` (checked, never trusted) and `testScenario` (`success`, `decline`, `delayed`) |
| `POST /api/v1/payments/provider-events` | Provider (signature) | Delayed result. `X-Provider-Signature` is an HMAC of the event using `PAYMENT_TEST_WEBHOOK_SECRET`; without the secret it answers 503 |
| `GET /api/v1/payments/:id` | Client (owner), Super Admin | One payment attempt |
| `GET /api/v1/orders/:id/escrow` | Order's client or student, Super Admin | Escrow status (`AWAITING_FUNDING` until paid) |
| `GET /api/v1/transactions` | Client, Student, Super Admin | Own history, paged. Students see completed payments only |
| `GET /api/v1/earnings` | Student | Held and released EGP from the student's own escrow rows |

Rules: the payable amount is always the order's agreed amount. A retried checkout with
the same key returns the same attempt; a new attempt is refused while one is pending or
paid. Result, ledger row, escrow and the order's move to `IN_PROGRESS` are written in one
transaction, so a failed or pending payment never starts funded work. A repeated provider
event is recognised by its id and has no second effect; a late or conflicting event on a
finished payment is ignored. If the provider is down, the attempt stays `PENDING`.

Dashboards now report real payment totals: client `payments`, student `earnings` and
Super Admin `finance`, all read from the same ledger and escrow rows, and a test checks that
they reconcile.

Migration `20261218140000_add_payments_and_escrow` adds `Payment`, `PaymentTransaction`,
`EscrowRecord`, `ProviderEvent` and, as a **placeholder, `Order` (TODO: sync with M2)**
with `OrderStatus`. `src/modules/payments/orders.adapter.js` is the only code touching
orders; M2 should replace it with calls to their order service and drop the placeholder
model, keeping `agreedAmountPiastres`. There is no endpoint to create orders yet, so a
demo needs M2's order creation.

**Not implemented, awaiting decisions:** fees, release to the student, refunds, disputes,
partial (50%) funding, remaining payments, Finance Committee review, a real sandbox
provider. Checkout charges the full agreed amount; the frontend's 50% demo is separate.
Payment results are not written to the audit log (no signed-in actor for provider events);
the immutable ledger is the record.

Verification: `npm test` passed all 125 unit tests (idempotency, decline, delayed and
repeated events, rollback, role access, own-records-only, reconciliation) using an in-memory
Prisma stand-in. The migration was generated with `prisma migrate diff` and **not applied**;
real SQL, row locking, concurrency and persistence after restart are untested.

## Committee case review API (M3) — 18 December 2026

Shared case workflow (`src/modules/cases`), used by Finance now and reusable by Support
and AI/Quality: mount `createCommitteeCasesRouter` with the committee, a base path and
`related` records. Backend only; no committee screens, as the Phase 2 plan requires.

| Route | Who | Purpose |
| --- | --- | --- |
| `GET /api/v1/admin/cases` and `/admin/cases/:id` | Super Admin | Inspect every committee's queue and a case's history |
| `POST /api/v1/admin/cases` | Super Admin | Open a case (committee, subjectType, subjectId, summary) |
| `POST /api/v1/admin/cases/:id/assign` | Super Admin | Assign to an **active member of the case's own committee** |
| `POST /api/v1/admin/cases/:id/decision` | Super Admin | Final decision on an escalated case (reason required) |
| `GET /api/v1/committee/finance/cases` and `/:id` | Finance member | Only cases assigned to them; detail adds history and the related payment, transaction, provider reference and escrow status |
| `POST /api/v1/committee/finance/cases/:id/resolve` | Finance member | Outcome `NO_ACTION_REQUIRED` or `ISSUE_CONFIRMED` plus reason |
| `POST /api/v1/committee/finance/cases/:id/escalate` | Finance member | Hand over to the Super Admin with a reason |

Statuses: `OPEN` → `ASSIGNED` → `RESOLVED`, or `ASSIGNED` → `ESCALATED` → `RESOLVED` (Super
Admin). Transitions are guarded, so repeats are idempotent and conflicting requests cannot
skip a state. Every change, its history row and its audit event commit together. A case
that is unassigned, assigned to someone else, or in another committee answers 404 to a
reviewer. Committee membership comes from `CommitteeAccount` (`src/middleware/committee.js`),
so no change to the session contract was needed. Committee members cannot reach
committee-account management or the audit log (Super Admin only), which a test covers.

A late or conflicting provider event, ignored by payments so it cannot change a finished
payment, now opens one Finance case (deduplicated by event id) for human review.

Decisions are **documentary only**: no outcome releases, refunds or moves money. Release,
refund and payout rules and any real sandbox actions wait for decisions OD-04 and OD-05.
The Super Admin dashboard also shows case counts by status.

Migration `20261218150000_add_review_cases` adds `ReviewCase` and `ReviewCaseEvent`.
Pending sync with M1: session could carry `committee` (the lookup is then skipped), and the
audit writer is still the placeholder. Support and AI/Quality still need their own mounting.

Verification: `npm test` passed all 144 unit tests with an in-memory Prisma stand-in. The
migration was generated with `prisma migrate diff` and **not applied**; real SQL,
concurrency and persistence after restart are untested.
## Service quotes API

Branch `feat/m2-quotes-api` adds `POST /api/v1/services/:id/quote` (SRS FR-C08). It has
no tables and no migration: a quote is calculated on demand from the stored terms.

| Item | Behavior |
| --- | --- |
| Access | Clients only (visitors 401, students and admins 403). |
| Request | `{ "packageId": "<uuid>", "extraIds": ["<uuid>"] }`. Totals, prices or days sent by the browser are ignored. |
| Response | `{ data: { serviceId, package, extras, totalEGP, deliveryDays, calculatedAt } }` with the selected terms copied. `providerId` is not included. |
| Calculation | Exact integer piastres: package price plus the extras' prices. Delivery days are the package days plus the extras' added days. |
| 400 | Malformed selection: missing or non-UUID package, duplicate or too many extras (at most 50). |
| 404 | Service is missing, malformed, draft or paused (all indistinguishable). |
| 409 `STALE_SELECTION` | A package or extra is archived or belongs to another service. Details list the fields. |
| 422 `QUOTE_TOO_LARGE` | Total above the 21,474,836.47 EGP storage bound. |

The quotes module reads services only through `getQuotableService` on the services
module. A quote is **not stored or reserved**, and it has no expiry: the orders module
(`feat/m2-orders-core-api`) calls `buildQuote` again at confirmation, so a stale
selection is rejected there and the agreed terms are copied into the order then.

**Verified:** 95 database-free unit tests (calculation, parsing, stale handling, HTTP
access control). **Unverified until a real database is available:** the
`getQuotableService` query against real data and live endpoints.

## Orders API (shared lifecycle, core)

Branch `feat/m2-orders-core-api` extends M3's placeholder `Order` model into the shared
order for both hiring paths, with migration `20261218190000_extend_orders` (SRS FR-C05,
FR-C08, FR-S08, FR-C11, FR-C04, FR-S07; NFR-13, NFR-14):

| Endpoint | Access | Purpose |
| --- | --- | --- |
| `POST /api/v1/proposals/:id/accept` | Owning client | Accept a proposal and create the order. 201 the first time, 200 on repeat. |
| `POST /api/v1/services/:id/orders` | Client | Confirm a service selection (`packageId`, `extraIds`). Requires an `Idempotency-Key` header (8 to 100 letters, digits, `-` or `_`). 201, or 200 on a retry with the same key. |
| `GET /api/v1/orders`, `GET /api/v1/orders/:id` | The order's client or student | List own orders (`status`, `source`, `page`, `pageSize`) and open one. Everyone else gets 404. |
| `POST /api/v1/projects/:id/close`, `/cancel` | Owning client | Close an open project, or cancel an open or closed one. Refused for committed work. |
| `DELETE /api/v1/services/:id` | Owning student | Remove a service no order references (204). |

**Exactly once.** Accepting a proposal selects the project, marks the proposal accepted
and inserts the order in one transaction; guarded writes and the unique `projectId` and
`proposalId` columns make a replay or a competing acceptance return the existing order
or a 409, never a second order or a half-accepted proposal. A service order is unique per
(`clientId`, `requestKey`); the key is bound to a fingerprint of the selection, so
reusing it for a different selection is a 409 `IDEMPOTENCY_CONFLICT`.

**Frozen terms.** The agreed amount, delivery days and a copy of the project, proposal,
package and extras are stored in `terms` at creation. Project orders use the
proposal's price, not the project budget. Service totals come from the server-side
quote, recalculated at confirmation, so a stale selection (409 `STALE_SELECTION`) creates
no order. Later listing edits cannot change an order.

**Payments.** M3's `payments/orders.adapter.js` keeps working unchanged: it uses only
`agreedAmountPiastres`, `status`, `clientId` and `updatedAt`, which still exist with the
same meaning. M3 may switch it to this module's service later.

**Not included (deliberately):**
- **Further status changes.** Only `AWAITING_PAYMENT` exists at creation; payment moves
  it to `IN_PROGRESS` (M3). Delivery, revisions and completion are in the next section.
- **Auto-rejecting the other proposals** when one is accepted (undecided; they keep
  their status and the project is `SELECTED`).
- **A verification gate.** One injected function allows any active client (BR-06 versus
  the undecided gates).
- **Cancelling or refunding an order** (cancellation rules and refund authority are
  undecided).
- **Super Admin oversight reads.** M3's admin APIs cover that.

**Verified:** `prisma validate`, client generation and database-free unit tests (287 at this branch).
The tests run the real projects, proposals, quotes and orders services over a shared
in-memory database whose `$transaction` snapshots and restores its tables.
**Unverified until a real database is available:** applying the migration (including
the temporary column defaults for existing rows), PostgreSQL's unique constraints and
row-level behavior under truly concurrent requests, foreign-key violations on removal,
and live endpoints.

## Order delivery API (notes, deliveries, revisions, acceptance)

Branch `feat/m2-order-delivery-api` adds `DELIVERED` and `REVISION_REQUESTED` to
`OrderStatus` and three tables (`OrderRequirement`, `Delivery`, `RevisionRequest`) with
migration `20261218200000_add_order_delivery` (SRS FR-C11, FR-S08; NFR-13, NFR-14):

| Endpoint | Access | Purpose |
| --- | --- | --- |
| `POST /api/v1/orders/:id/requirements` | The order's client | Add a coordination note (`note`, up to 2000 characters, at most 20 per order) while the order is unpaid, in progress, delivered or in revision. |
| `GET /api/v1/orders/:id/requirements` | Client or student of the order | Read the notes, oldest first. |
| `POST /api/v1/orders/:id/deliveries` | The order's student | Submit work (`message`, up to 5000 characters). Allowed from `IN_PROGRESS` or `REVISION_REQUESTED`; moves the order to `DELIVERED`. |
| `GET /api/v1/orders/:id/deliveries` | Client or student of the order | Full delivery history, each with its revision request if any. |
| `POST /api/v1/orders/:id/revision-requests` | The order's client | Ask for changes to the latest delivery (`reason`, up to 2000 characters). `DELIVERED` becomes `REVISION_REQUESTED`. |
| `POST /api/v1/orders/:id/complete` | The order's client | Accept the latest delivery; `DELIVERED` becomes `COMPLETED`. Repeating it returns 200 with no change. |

**Flow:** `IN_PROGRESS` -> `DELIVERED` -> (`REVISION_REQUESTED` -> `DELIVERED` ...) -> `COMPLETED`.
Anyone who is not the order's client or student gets the same 404 as a missing order; a
participant on the wrong side gets 403. Order, author, delivery number and status are never
taken from the request body.

**Exactly once.** The status change, the delivery number and the delivery row commit in one
transaction. The status write is guarded (it only applies from the expected status and for
the acting user), so a double click or parallel submissions create one delivery and the
rest get 409. `(orderId, number)` is unique, and a delivery can have at most one revision
request (`deliveryId` unique). Order status is only written by the orders service
(`transition`), never by this module directly.

**Not included (deliberately):**
- **Revision limits** (undecided, OD-10): there is no cap.
- **Automatic completion** after a deadline or silence (undecided).
- **Releasing money or fees on completion**: escrow release belongs to M3 and is undecided.
- **Cancellation** of a funded or delivered order (undecided).
- **File attachments**: delivery is text only until M1's files module is wired in.
- **Notifications** to the other side (messaging belongs to M1).

**Verified:** `prisma validate`, client generation, an offline-generated migration, and 307
database-free unit tests (20 new). The new tests cover the full flow, wrong-side and
stranger access, validation, double clicks, parallel submissions, a revision racing an
acceptance, and rollback when saving fails, over an in-memory database whose transactions
run one at a time and restore their tables on failure.
**Unverified until a real database is available:** applying the migration (adding enum
values to `OrderStatus` on the shared database), PostgreSQL's unique constraints and
locking under truly concurrent requests, and live endpoints.

## Real database verification (M2, 18 December 2026)

All 21 migrations were already applied on the shared Supabase database
(`prisma migrate status`: up to date). A scripted end-to-end run then exercised the real
routers and services against it, using fictional `.invalid` users and temporary test
rows that were deleted afterwards (every table's row count matched its starting count).
35 of 35 checks passed:

- project, proposal, accept, sandbox payment, requirement note, delivery, revision,
  completion, and the service path (service, quote, order) all worked;
- 3 racing acceptances, 5 racing deliveries, 3 racing revision requests and 5 racing
  service orders with one `Idempotency-Key` each produced exactly one row;
- retries returned the original payment and order; strangers got 404, wrong roles 403.

**Bug the run found (fixed):** creating a project or a service failed with a Prisma
validation error, because a raw `clientId`/`studentId` was combined with relation
connects (category, skills), and a service create used `skills.set`, which only updates
allow. The in-memory fakes had not enforced this; they now reject both shapes.

**Still not verified:** the run used a test harness that sets `req.user` directly, so the
real session-cookie login path, the file/profile modules, and real browser requests were
not part of it. Taxonomy is not seeded on the database (0 categories), so the public
catalogue is empty until the taxonomy seed is run. A completed order still holds its
escrow (`releasedEGP` stays 0), by design until the release rules are decided.

## Reviews API (client to student)

Branch `feat/m2-reviews-api` adds the `Review` table with migration
`20261218210000_add_reviews` (SRS FR-C14, BR-11, PR-04; NFR-13, NFR-14):

| Endpoint | Access | Purpose |
| --- | --- | --- |
| `POST /api/v1/orders/:id/review` | The order's client | Rate the student: `rating` (whole number 1 to 5, required) and `comment` (optional text up to 2000 characters). 201. |
| `GET /api/v1/orders/:id/review` | Client or student of the order | Read the order's review (404 if none yet). |
| `GET /api/v1/students/:id/reviews` | Public | A student's published reviews (`page`, `pageSize` up to 50), newest first, with `summary`: `count`, `averageRating` (two decimals, `null` when none) and a 1 to 5 `breakdown`. |

**Rules.** Only the client of a `COMPLETED` order can review it, once. Orders that are
unpaid, in progress, delivered, in revision or cancelled return 409
`ORDER_NOT_COMPLETED`; a second review (including a double click or parallel requests)
returns 409 `ALREADY_REVIEWED` because `orderId` is unique. The reviewer, student, order
and status are taken from the order and session, never the body. Strangers get the same
404 as a missing order; the student gets 403 on the write. Public reads show the reviewer
only as first name and last initial (for example "Mina Z."), never an id or email. The
rating range is also enforced by a database CHECK constraint, so no code path can store
an invalid rating.

**`HIDDEN` status.** Reviews have `PUBLISHED` or `HIDDEN`. Nothing sets `HIDDEN` yet:
hiding and restoring belong to Marketplace Operations (FR-MO03, a later branch). Hidden
reviews are excluded from lists and from the summary.

**Not included (deliberately):**
- **Editing or deleting a review**, and any edit window (undecided: "Can users edit a
  published review, and for how long?").
- **Student-to-client reviews** (FR-S13: direction and eligibility need approval).
- **Student replies**, review reporting and moderation actions.
- **Writing the rating onto profiles.** Profiles are M1/M5's; they can read the summary
  endpoint.
- **A verification gate** (undecided, like the other modules).

**Verified:** `prisma validate`, client generation, an offline-generated migration, and
database-free unit tests (15 new: eligibility by status, validation, one review per order
even in parallel, wrong-side and stranger access, hidden reviews, summary maths, privacy
of the reviewer name, HTTP access). **Unverified until applied to the real database:** the
migration itself (including the CHECK constraint and unique index), and live endpoints.

## Discovery and skills matching API

Branch `feat/m2-discovery-matching-api` adds read-only, public discovery over open
projects and published services (SRS FR-V02, FR-S04, FR-C07; NFR-11). It adds no tables
and no migration; it reads through the projects, services and taxonomy services.

| Endpoint | Purpose |
| --- | --- |
| `GET /api/v1/freelancers` | Students with at least one published service matching every filter: `q` (name, title, description, skill and category labels), `category`, `skill`, `priceMin`/`priceMax` (EGP, on the service's starting price), `sort` (`name`, `name_desc`, `price_low`, `services`), `page`, `pageSize` (up to 50). |
| `GET /api/v1/matching/projects` | Open projects for chosen `skills` (comma list, up to 10) and/or `category`. |
| `GET /api/v1/matching/services` | Published services for chosen skills and/or category, with the provider's public name. |
| `GET /api/v1/matching/freelancers` | Students matched through their single best published service. |

**How matching works (disclosed in every response as `method`).** Rule-based, no AI:
listings are ranked by how many of the selected skills they list, then by title (or
name) and id. A chosen category is a strict filter; with skills selected, at least one
must overlap. Each result has `match.explanation` in plain words (for example "Matches 2
of your 3 selected skills: React, Figma."), the shared skill ids and a `partial` flag.
There is no score, confidence or probability, and price, ratings, reviews, orders and
the caller's account are never used. A student's skills from different services are
never combined. This mirrors the Phase 1 `/recommendations` and `/freelancers` rules.

**Privacy.** People appear only as first name and last initial ("Salma F."), through the
shared `src/shared/names.js` (also used by reviews). Drafts and paused services, and
non-open projects, never appear. Unknown skills or categories return 400, so a typo is
never shown as "no matches".

**Limits.** Each request considers at most the 500 newest open projects or published
services (`MAX_CANDIDATES`); the directory is grouped and paged after that, in memory.
Fine for the academic catalogue; a larger catalogue would need database-side grouping.

**Not included (deliberately):** AI or learned matching, profile-based matching
(profiles are M1/M5's, and matching inputs are always chosen explicitly), availability,
ratings in ranking, saving feedback ("helpful/not relevant") or committee escalation
(OD-11 and the AI and Quality Committee's work are open).

**Verified:** 337 database-free unit tests (15 new), and a real-database run against
Supabase with temporary fictional listings (deleted afterwards; row counts unchanged):
11 of 11 checks passed. That run found a bug the unit tests had hidden: projects expose
`requiredSkillIds` while services expose `skillIds`, and `/matching/projects` crashed.
It is fixed, and the test stub now uses the real field names.

## Marketplace Operations API (reports and moderation)

Branch `feat/m2-marketplace-ops-api` plugs the Marketplace Operations Committee into the
shared case workflow from M3's `cases` module (open, Super Admin assignment, resolve,
escalate, final decision, history and audit). No new tables or migration (SRS FR-MO01
to FR-MO05, BR-11).

| Endpoint | Access | Purpose |
| --- | --- | --- |
| `POST /api/v1/reports` | Signed-in client or student | Report a `Project`, `Service`, `Proposal` or `Review` (`subjectType`, `subjectId`, `reason` up to 500 characters). Opens one case per reporter and item: 201 the first time, 200 on a repeat. The reporter never receives the case id. |
| `GET /api/v1/committee/marketplace/cases`, `/:id` | Assigned Marketplace Operations reviewer | M3's reviewer routes for this committee. The case view's `related` shows the reported item's content and status, owner ids and how many reports name it; never names, emails, messages or payment data. |
| `POST /api/v1/committee/marketplace/cases/:id/resolve`, `/escalate` | Assigned reviewer | M3's workflow (outcomes `NO_ACTION_REQUIRED` or `ISSUE_CONFIRMED`; escalation to the Super Admin). |
| `POST /api/v1/committee/marketplace/cases/:id/review-visibility` | Assigned reviewer, case `ASSIGNED`, subject a `Review` | `action` `HIDE` or `RESTORE` with a `reason`. Changes the review's status, and writes a case history entry and an audit event in the same transaction. Repeating an action already in effect changes nothing. |

**Who can report what.** Only what the reporter can see: non-draft projects (or their
own draft), published services, published reviews, and proposals on the reporter's own
project. Anything else returns the same 404 as a missing item. Admins and committee
members do not use this endpoint.

**Changes to M3's cases module (small, additive):** `cases.service.js` exports
`loadAssigned` and `logAction` so a committee module can act on a case's subject through
the existing history and audit code; `cases/index.js` mounts this committee's reviewer
routes at `/committee/marketplace/cases`, adds its `related` reader and exports
`requireCommittee`. Finance behaviour is unchanged (all case tests pass).

**Not included (deliberately):**
- **Hiding, pausing or rejecting projects, services or proposals.** The approved action
  set and each committee's authority are open (OD-09, OD-10), and a moderation hold
  would need new statuses the owner cannot override. Reviewers record the outcome on the
  case; content actions on listings wait for that decision.
- **An appeal process** (OD-09) and notifying the reporter or the author.
- **Automated flags** (FR-MO04): no automated moderation exists; every case is opened by
  a person's report or by the Super Admin.

**Verified:** 350 database-free unit tests (13 new, running M3's real case service), and a
real-database run on Supabase with temporary fictional accounts (deleted afterwards; row
counts unchanged): 13 of 13 checks passed, covering a report, parallel duplicate reports,
assignment (and refusal to assign to another committee), the reviewer's view, scoped
access, resolution, history and audit rows. **Not yet run live:** hiding and restoring a
review, because the `Review` migration is not applied to Supabase yet.
