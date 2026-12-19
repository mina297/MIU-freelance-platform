# Member 1 — Phase 2 identity verification backend

18 December 2026. Scope follows items 3–4 of the [Phase 2 distribution](../05-DEVELOPMENT/PHASE2_WORK_DISTRIBUTION.md). Requirements reviewed: FR-S02, FR-C02, FR-VC01–FR-VC05, FR-X04, FR-X05, NFR-08, NFR-09, NFR-11, BR-06, SR-18. This does not mark any SRS requirement complete, and it does not finish Member 1's Phase 2 work (messaging and notifications remain).

All evidence is **simulated**. No image, face or document data is accepted, stored or returned, and no biometric or identity provider is called. Every verification response carries `simulated: true`.

## What is implemented (backend)

| Area | Behavior |
| --- | --- |
| Submission | `POST /verification/cases` (Student, Client). Requires consent and a simulated "face and document in one view" check. A student presents `MIU_STUDENT_ID`; a client presents `GOVERNMENT_ID`. Unknown fields, including any image data, are rejected. |
| Duplicates | A user holds at most one active case (`PENDING` or `ESCALATED`). Retrying or double-clicking returns the active case with `created: false`. A partial unique index enforces this in the database, so concurrent requests cannot bypass it. |
| Attempt history | Every submission is a new `VerificationCase` row (`attempt` 1, 2, …). Earlier attempts are never overwritten and are shown to reviewers. |
| Resubmission | Allowed only after a reviewer requests it (`RESUBMISSION_REQUESTED`). After `REJECTED` or `APPROVED` a new submission returns 409. No attempt limit is applied (open decision OD-19). |
| Status | `GET /verification/me` returns status, `canSubmit`, the reviewer's reason for a rejection or resubmission request, and the attempt list. Reviewer ids and internal notes are never returned. |
| Review | Cases use Member 3's `ReviewCase` system (committee `VERIFICATION`, subject type `VerificationCase`). Only the Super Admin assigns. A reviewer sees only cases assigned to them in their own committee; any other case looks like a missing one (404). |
| Reviewer detail | Applicant name and role, document type, attempt history and the labelled-simulated evidence. No email, account, finance or marketplace data. Every view writes a `verification.evidence_viewed` audit event; if that write fails nothing is returned. |
| Decision | `POST /committee/verification/cases/:id/decision` with `APPROVED`, `REJECTED`, `RESUBMISSION_REQUESTED` or `ESCALATED` and a required reason. One transaction updates the verification case, the review case and its history, `User.verificationStatus` and the audit event. Replaying the same decision is a no-op; a conflicting one is 409; concurrent conflicting decisions produce one winner. |
| Escalation | An escalated case stays the user's active case. The Super Admin decides it with `POST /admin/verification/cases/:id/decision` (`APPROVED`, `REJECTED`, `RESUBMISSION_REQUESTED`). The generic `POST /admin/cases/:id/decision` refuses verification cases (409) because it would close the case without updating the applicant. |
| Eligibility (BR-06) | `getVerificationEligibility`, `assertVerified` and `requireVerified` in `backend/src/modules/verification/eligibility.js` (re-exported from the module index). See below. |
| Committee accounts | Member 3's `/admin/committee-accounts` operations already provision, update and suspend committee accounts; no new M1 operation was needed for this task. |

## BR-06 eligibility helper — for Member 2

```js
const { getVerificationEligibility, assertVerified, requireVerified } = require("../verification");

getVerificationEligibility(req.user);
// { eligible: true,  code: "VERIFIED",              verificationStatus: "APPROVED" }
// { eligible: false, code: "VERIFICATION_REQUIRED", verificationStatus: "PENDING" | "REJECTED" | ... }
// { eligible: false, code: "ACCOUNT_INACTIVE" | "UNAUTHENTICATED", ... }
// { eligible: true,  code: "NOT_APPLICABLE" }   // ADMIN and COMMITTEE accounts

assertVerified(req.user);                 // inside a service: throws AppError 403 VERIFICATION_REQUIRED
router.post("/...", requireAuth, requireVerified, handler);   // as route middleware
```

`req.user` already carries `role`, `accountStatus` and `verificationStatus` from the session. The function reads nothing else and changes nothing.

**It is not wired into any marketplace route.** Which actions are restricted (BR-06 says "restricted marketplace actions") and when to turn it on is Member 2's decision for their own endpoints, coordinated with the team. Until those routes call it, **BR-06 is not enforced by the backend**, and the frontend's demo gating does not count as enforcement.

## Environments without the migration

If the `VerificationCase` table does not exist, every `/verification/*`, `/committee/verification/*` and `/admin/verification/*` route answers **503** `FEATURE_UNAVAILABLE`, "Identity verification is not available in this environment yet.", with no table or SQL details. Authorization still runs first. All other routes are unaffected. This fallback was tested on a database with every migration except verification. Supabase now has this migration, as recorded below.

## Provider interface (mock now, external later)

`backend/src/modules/verification/provider/index.js` defines the only seam to an identity vendor: `assess({documentType, faceAndDocumentInFrame})` returns `{provider, simulated, signals: {documentCheck, liveness, faceMatch}}`, each signal one of `NOT_AVAILABLE | PASS | FAIL | INCONCLUSIVE`. The request carries no image, video or biometric bytes, and the service reduces every answer to that closed shape (otherwise 502 `PROVIDER_INVALID_RESPONSE`). It is called before the database transaction, so an outside call never holds a lock, and a failure creates nothing.

- `VERIFICATION_PROVIDER` unset or `mock` (default): the mock reports every signal `NOT_AVAILABLE`, never a fake pass. Evidence stays marked simulated.
- `VERIFICATION_PROVIDER=external`: a placeholder that makes no network call and fails closed (503 `PROVIDER_UNAVAILABLE`). No vendor, AWS or image-processing code exists. Any other value stops startup.
- A real provider must be approved first (OD-20) and a real capture would need a new, separately reviewed privacy design before the request may carry media.

## Client type — open decision (OD-18)

The SRS distinguishes an MIU-connected client from an external client "using an approved account-origin method" (FR-C02), and the account email format does not prove MIU affiliation. No method is approved. Therefore:

- the role alone is not used to decide;
- the backend does not label any client "external" or "MIU-connected" and stores no such field;
- **temporary, incomplete path:** every client is currently asked for `GOVERNMENT_ID`, because that is the only client path the SRS defines. That does not mean every client is external. The API says so: `GET /verification/me` and the reviewer detail return `documentPath: {requiredDocumentType, provisional: true, note}` for clients (`provisional: false` for students), and reviewers see `affiliation.method: null` with a note that affiliation is not established. The flag is `PROVISIONAL_DOCUMENT_ROLES` in `verification.validation.js`; remove it when the method is approved;
- no approval grants or claims university affiliation. A visual or document match does not prove it.

When the team approves a method, add it as an explicit field set by that method, not inferred from role or document choice.

## Data and migration

`backend/prisma/migrations/20261218220000_add_verification_cases/migration.sql` adds `VerificationCase`, the `VerificationDocumentType` enum, the partial unique index `VerificationCase_one_active_per_user`, an `attempt >= 1` check and the same row-level-security lockdown as every other table. `schema.prisma` cannot express the partial index, so a future `prisma migrate dev` must keep it. **Applied to the isolated local test database and, after the user's authorization, to the shared Supabase database on 18 December 2026.**

### Shared Supabase activation — 18 December 2026

The user authorized the next activation step after local browser acceptance.
Read-only preflight confirmed verification was the only local pending migration,
all matching applied checksums were unchanged, no migration was failed, the
verification table/type were absent and the required review/account schema was
present. Two finance migrations already applied on Supabase but absent from this
checkout were preserved. A second guarded preflight checked the same conditions
immediately before `prisma migrate deploy --config prisma7.config.ts` on the
configured session connection. Only `20261218220000_add_verification_cases` was
applied successfully; no reset, seed, user-status change or `.env` edit occurred.

Post-deploy read-only checks confirmed the completed migration record, all four
indexes, RLS enabled and no SELECT access for `anon`/`authenticated`. The actual
verification service successfully read an active applicant's status from
Supabase and returned `simulated: true`; no applicant identifiers were logged.
The running backend health returned 200 and anonymous `/verification/me` returned
401. No verification submissions, decisions or test accounts were created on
Supabase. The previous signed-in browser journey remains the local-test result;
an authenticated hosted-database browser submission was not performed here.
Existing error screens can retry or reload to request the now-available status.
This activates the simulated workflow, not a biometric provider or BR-06 wiring.

## Screens — implemented simulated workflow

`/verify`, `/verify/pending` (Student, Client) and `/committee/verification`
(Verification) are registered to their feature pages in
`frontend/src/app/routeConfig.js`. They use the existing shell and design system:

1. `/verify` — instructions and consent, a clearly labelled simulated capture step, then `POST /verification/cases`. Handle: already active (200, `created: false`), already verified, not allowed to resubmit (409 `RESUBMISSION_NOT_REQUESTED`), capture incomplete (422), network failure with retry.
2. `/verify/pending` — `GET /verification/me`: status, attempt history, reviewer reason, `canSubmit` link back to `/verify`.
3. `/committee/verification` — the reviewer's assigned queue (`GET /committee/verification/cases`), a case detail (`GET …/:id`) and a decision form with a required reason. Show the simulated-evidence notice and never describe signals as verified facts.

All three have loading, empty/error and English/Arabic states and a simulation
notice. The temporary client-document path is disclosed to applicants/reviewers.
No camera, file upload or actual automated identity check is performed.

### Repeatable browser acceptance without a database reset

`backend/scripts/verification-journey.js` loads only `.env.test` through the
existing localhost/`miu_freelance_test` guard. Set an absolute
`VERIFICATION_JOURNEY_DIR` outside the repository for its local manifest/logs.
Build the frontend first, then run from `backend/`:

```text
node scripts/verification-journey.js prepare
node scripts/verification-journey.js serve
```

`prepare` creates seven new fictional accounts with unique IDs/emails and a
run-specific rate-limit secret. It refuses to overwrite an existing run manifest.
`serve` hosts the real app and built frontend at `http://127.0.0.1:3102`, with
mock verification and no remote storage provider. It does not modify `.env` or
the normal backend. `assign` uses the real admin API and selects only open review
cases whose verification subjects belong to this run; `approve-escalated` selects
only the run's student's escalated case. `inspect` reports this run's states.

After browser acceptance, stop the preview and run `cleanup`. Cleanup validates
fixture identities, deletes only their related cases/events/audits/accounts and
compares all pre-existing user IDs/verification statuses to the saved baseline
inside the same transaction. It does not reset other accounts, review cases or
shared rate limits. Use a different directory for each subsequent run. The local
manifest contains fictional test credentials and must not be committed/shared.

Optional `network.json` in that directory injects failures only on verification
routes: `{ "status": 503 }`, `{ "method": "POST", "status": 500 }`, or
`{ "method": "POST", "status": 409 }`; `{}` restores normal responses.
This is isolated test middleware, not product behavior.

The previous external scratchpad `journey.mjs` was inspected but not executed;
browser actions in this follow-up used the supported computer-use browser tool.
No broad database reset was necessary.

## Tests

### Latest follow-up results — 18 December 2026

Executed in this follow-up: 11/11 frontend verification model/render tests,
frontend lint and build, 29/29 focused backend verification/provider/case tests,
and 34/34 real PostgreSQL integration tests. The additional integration check
proves that aging/cleaning auth test fixtures preserves an unrelated rate-limit
row. Auth integration hooks now track only keys created by their process, with
a unique secret shared across that process's app instances; whole-table cleanup
and unscoped rate-limit aging were removed. The complete frontend/backend unit
suites were not rerun in this follow-up. The existing build-size advisory remains.

The signed-in browser journey used the real API/database and the built frontend
on 3102. Verified: applicant validation and submission for both roles; client
provisional-path disclosure; pending state; a reviewer sees no cases before
assignment; another reviewer sees no assigned cases; applicant committee access
is denied; mandatory reviewer decision/reason; resubmission with retained
attempts; client rejection and reason; escalation; final admin approval through
the real API and the applicant's approved state; no new form after approval.
Failure checks covered server-load error, 503 unavailable, retry recovery,
failed POST retaining both checkboxes, successful POST retry, and 409 decision
feedback followed by Reload case and a successful decision. Anonymous applicant
and committee routes both redirected to Login.

Viewport checks at 390×844 found no horizontal overflow on form/status/reviewer
detail. Arabic status and reviewer screens were translated and RTL; reviewer
desktop RTL at 1440×900 also fit. No native mobile-device or full screen-reader
acceptance is claimed. Browser viewport overrides were reset after verification.

The preview was stopped and its seven newly created accounts and related cases
were removed using the guarded cleanup command. All seven pre-existing account
IDs and verification statuses matched the baseline. The previously running test
PostgreSQL cluster was left running. No Supabase migration, runtime `.env`
change, page/CSS redesign, commit or push was performed.

- `backend/tests/verification-eligibility.test.js` (5): eligibility matrix and strict input validation (unit).
- `backend/tests/verification-provider.test.js` (5): provider selection, fail-closed placeholder, closed response shape, no media field in the request, 503 for a missing table.
- `backend/tests/integration/verification.test.js` (11, real PostgreSQL; includes the unconfigured-provider and provisional-client-path checks): submission, replay and 8-way concurrent submission creating one case, the database refusing a second active case, role/document rules, authentication and suspension, the full reviewer journey with attempt history, rejection without resubmission, cross-committee/unassigned/applicant denial, escalation and Super Admin decision, audit-failure rollback, and conflicting concurrent decisions.
- `npm run test:db` now includes the verification file. It uses `backend/.env.test` (git-ignored) pointing to the isolated `miu_freelance_test` database on `127.0.0.1:55436`. To recreate it on Windows: `initdb -D <dir> -U postgres -A trust`, start it with `pg_ctl -D <dir> -o "-p 55436 -c listen_addresses=127.0.0.1" start`, create `backend/.env.test` containing `TEST_DATABASE_URL="postgresql://postgres@127.0.0.1:55436/miu_freelance_test?schema=public"` and a test-only `AUTH_RATE_LIMIT_SECRET`, then run `npm run test:db:setup` and `npm run test:db` from `backend/`. The scripts refuse any database other than a local `miu_freelance_test`.

## Not done / depends on others

- Real camera/media capture, provider integration and retention policy remain planned.
- BR-06 enforcement — Member 2's routes.
- Applicant notification of an outcome — Member 1's later notifications task; the applicant sees the result on `/verification/me`.
- Retry limits, evidence retention and provider choice — team decisions (OD-19, OD-20).
- An authenticated browser submission against Supabase was not exercised; the
  deployed schema and service read were verified without mutating account data.
