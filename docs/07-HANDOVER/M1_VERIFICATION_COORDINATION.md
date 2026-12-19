# Member 1 — verification: handover to Member 2 and coordination with Member 3

18 December 2026. This is a request for action from two teammates, not a record of their agreement. Neither change below has been acknowledged yet; the status column says so. Background: [Member 1 verification](MEMBER1_BACKEND_VERIFICATION.md).

## For Member 2 — wiring BR-06 into marketplace routes

BR-06: students must complete verification before restricted marketplace actions, and external clients must complete applicable government-ID verification. Member 1 supplies the check; **Member 2 decides which actions are restricted and turns it on**, because those routes are Member 2's. Until a route calls it, the backend does not enforce BR-06 there, and the frontend's demo gating is not enforcement.

### The shared function

`backend/src/modules/verification/eligibility.js`, re-exported by `require("../verification")`:

```js
const { getVerificationEligibility, assertVerified, requireVerified } = require("../verification");

assertVerified(req.user);                       // in a service; throws AppError(403, "VERIFICATION_REQUIRED")
router.post("/projects/:id/publish", requireAuth, requireVerified, handler);   // as middleware, after requireAuth
const { eligible, code } = getVerificationEligibility(req.user);               // when you want to branch instead of throw
```

| Result | Meaning |
| --- | --- |
| `eligible: true, code: VERIFIED` | Student or client with `verificationStatus = APPROVED`. |
| `eligible: false, code: VERIFICATION_REQUIRED` | Student or client in `PENDING`, `REJECTED`, `RESUBMISSION_REQUESTED` or `ESCALATED`. HTTP 403 with that `error.code`. |
| `eligible: false, code: ACCOUNT_INACTIVE` / `UNAUTHENTICATED` | Suspended, banned or missing user. |
| `eligible: true, code: NOT_APPLICABLE` | `ADMIN` and `COMMITTEE` accounts, which are not marketplace participants. |

`req.user` already has `role`, `accountStatus` and `verificationStatus`, refreshed from the database on every request by `attachSessionUser`, so a decision applies to the applicant's next request without a new sign-in. The function reads only `req.user`; it never trusts a body or header.

### Checklist for Member 2

1. Decide the restricted actions. The current frontend demo gates verified publishing and editing of projects and services and proposal submission (see Known Issues, Projects and Proposals); these are candidates, not a decision made by Member 1.
2. Call `requireVerified` (or `assertVerified` in the service, before any write) on each chosen action. Check it **before** side effects.
3. Do not apply it to reads that must stay public, or to actions the owner needs to recover (for example withdrawing a proposal).
4. Add tests per route: an `APPROVED` user succeeds; `PENDING`, `REJECTED`, `RESUBMISSION_REQUESTED` and `ESCALATED` get 403 `VERIFICATION_REQUIRED`; a suspended user gets 403.
5. Surface `VERIFICATION_REQUIRED` in the UI as a link to `/verify`.
6. Record the final list of enforced actions in the module docs. BR-06 may be described as enforced only for those routes.

**Status:** not started. Waiting on Member 2.

## For Member 3 — change to the generic case decision route

**File:** `backend/src/modules/cases/cases.service.js`, `finalDecision`. One added guard (about four lines):

```js
if (found.subjectType === "VerificationCase") throw invalidState("Decide verification cases through the verification endpoint.");
```

**Why.** `POST /admin/cases/:id/decision` moves an escalated `ReviewCase` to `RESOLVED` with one of two documentary outcomes (`NO_ACTION_REQUIRED`, `ISSUE_CONFIRMED`). For a verification case that would close the case while leaving the applicant `ESCALATED` with no way to continue, and would leave `VerificationCase` and `User.verificationStatus` out of step with the review case. Verification cases are therefore decided through `POST /admin/verification/cases/:id/decision`, which updates all four records and the audit event in one transaction.

**Effect on Member 3's module.** None for Finance, Marketplace Operations or any other `subjectType`. `assign`, listing and `GET /admin/cases` still work for verification cases. The committee reviewer routes in `cases.routes.js` are not mounted for `VERIFICATION`; Member 1 mounts its own.

**Alternative if Member 3 prefers.** Replace the guard with a per-`subjectType` decision hook in `createCasesService` that Member 1 registers. It is a larger change to a shared service, so the guard was chosen as the smallest coherent one.

**Tests.** `backend/tests/integration/verification.test.js` (escalation test) asserts the generic route answers 409 and leaves the case `ESCALATED`. `backend/tests/cases.test.js` still passes (24/24 with the new unit files).

**Status:** applied in Member 1's working tree and not yet reviewed by Member 3. Please confirm or request the hook alternative before this merges.

### Message to send

> Member 3: verification cases reuse your ReviewCase system (committee VERIFICATION, subjectType "VerificationCase"). I added one guard in `cases.service.js` `finalDecision` so the generic admin decision refuses those cases; they are decided via `/admin/verification/cases/:id/decision`, which also updates the applicant. Other committees are unaffected. Can you review that line and tell me if you want a hook instead?
>
> Member 2: `requireVerified` / `assertVerified` are ready (see M1_VERIFICATION_COORDINATION.md). Please choose the restricted actions and wire them into your routes; I have not changed any of your routes.
