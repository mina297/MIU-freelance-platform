# MIU Backend

Initial Phase 2 Express application with a shared Prisma Client and initial User
migration. Authentication and other feature APIs are not implemented yet.

## Local setup

From `backend/`, install the locked dependencies with `npm ci`, then run
`npm start`. The default URL is `http://localhost:3099`. An optional `PORT`
environment variable overrides port 3099. Stop the server with Ctrl+C.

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
format is `scrypt$N$r$p$saltHex$keyHex`. Future login must verify this format;
backend login is not implemented yet. Reserved `.test` emails assert no MIU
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
