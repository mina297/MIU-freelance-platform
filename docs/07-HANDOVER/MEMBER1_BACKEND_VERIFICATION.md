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

If the `VerificationCase` table does not exist (the migration has not been applied, as on Supabase today), every `/verification/*`, `/committee/verification/*` and `/admin/verification/*` route answers **503** `FEATURE_UNAVAILABLE`, "Identity verification is not available in this environment yet.", with no table or SQL details. Authorization still runs first. All other routes are unaffected. Verified against the real application and sessions on a database with every migration except this one: `/health`, `/projects` and `/users/me` returned 200.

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

`backend/prisma/migrations/20261218220000_add_verification_cases/migration.sql` adds `VerificationCase`, the `VerificationDocumentType` enum, the partial unique index `VerificationCase_one_active_per_user`, an `attempt >= 1` check and the same row-level-security lockdown as every other table. `schema.prisma` cannot express the partial index, so a future `prisma migrate dev` must keep it. **The migration was applied only to the isolated local test database. It has not been applied to Supabase.** Applying it there needs an explicit decision from the team.

## Screens — what exists and what is needed

Existing: `/verify`, `/verify/pending` (Student, Client) and `/committee/verification` (Verification) are registered in `frontend/src/app/routeConfig.js` but have no feature page; they show the generic placeholder. **No frontend file was changed.** To connect them the team must approve and add:

1. `/verify` — instructions and consent, a clearly labelled simulated capture step, then `POST /verification/cases`. Handle: already active (200, `created: false`), already verified, not allowed to resubmit (409 `RESUBMISSION_NOT_REQUESTED`), capture incomplete (422), network failure with retry.
2. `/verify/pending` — `GET /verification/me`: status, attempt history, reviewer reason, `canSubmit` link back to `/verify`.
3. `/committee/verification` — the reviewer's assigned queue (`GET /committee/verification/cases`), a case detail (`GET …/:id`) and a decision form with a required reason. Show the simulated-evidence notice and never describe signals as verified facts.

All three need loading, empty, error and English/Arabic states. Design them within the existing design system before implementation.

## Tests

- `backend/tests/verification-eligibility.test.js` (5): eligibility matrix and strict input validation (unit).
- `backend/tests/verification-provider.test.js` (5): provider selection, fail-closed placeholder, closed response shape, no media field in the request, 503 for a missing table.
- `backend/tests/integration/verification.test.js` (11, real PostgreSQL; includes the unconfigured-provider and provisional-client-path checks): submission, replay and 8-way concurrent submission creating one case, the database refusing a second active case, role/document rules, authentication and suspension, the full reviewer journey with attempt history, rejection without resubmission, cross-committee/unassigned/applicant denial, escalation and Super Admin decision, audit-failure rollback, and conflicting concurrent decisions.
- `npm run test:db` now includes the verification file. It uses `backend/.env.test` (git-ignored) pointing to the isolated `miu_freelance_test` database on `127.0.0.1:55436`. To recreate it on Windows: `initdb -D <dir> -U postgres -A trust`, start it with `pg_ctl -D <dir> -o "-p 55436 -c listen_addresses=127.0.0.1" start`, create `backend/.env.test` containing `TEST_DATABASE_URL="postgresql://postgres@127.0.0.1:55436/miu_freelance_test?schema=public"` and a test-only `AUTH_RATE_LIMIT_SECRET`, then run `npm run test:db:setup` and `npm run test:db` from `backend/`. The scripts refuse any database other than a local `miu_freelance_test`.

## Not done / depends on others

- Frontend screens (above) — need team approval of the design.
- BR-06 enforcement — Member 2's routes.
- Applicant notification of an outcome — Member 1's later notifications task; the applicant sees the result on `/verification/me`.
- Retry limits, evidence retention and provider choice — team decisions (OD-19, OD-20).
- Applying the migration to Supabase and a signed-in browser check.
