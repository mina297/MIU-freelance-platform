
---
title: Testing Strategy
type: quality-assurance
status: proposed
tags: [MIU, testing, QA]
---

# MIU Freelance Platform — Testing Strategy

Final QA audit (25 December 2026): backend **480/480**, frontend **599/599**, isolated
PostgreSQL integration **46/46**, QA API checks **1,404/1,404** and Chrome checks
**50/50** passed; lint, build and Prisma validation passed. Stripe, Google, AI, email
and storage were emulated. See the
[QA report](../07-HANDOVER/QA_REPORT_2026-12-25.md). Do not run the frontend tests while
driving the Vite development server: they share a cache and fail with React errors.

Authentication policy verification (18 December): **88 backend tests**, **20 real
PostgreSQL/HTTP integration tests**, **36 focused frontend/API/controller/language
checks**, and **18 route/provider/registration regressions** passed (frontend groups
overlap). Frontend lint/build passed, retaining the existing chunk-size warning.
Tests use explicit memory adapters only for deterministic unit tests; production
and database integration use the shared PostgreSQL bucket implementation.
Two apps share quotas; parallel Register requests cannot exceed five admissions;
rolling Login failures/success resets/independent IP budget and cross-IP access,
known/unknown Forgot 429 privacy, exact token lifetime, proxy spoof rejection,
server Retry-After parsing, duplicate suppression and Reset-only in-flight native
disable/countdown release are covered. Test-only event aging verifies real DB
expiry without waiting 15 minutes. The temporary database was stopped; Supabase
was used only to apply the additive protected-table migration, not for fixtures.
No full frontend suite, live browser acceptance or real inbox delivery is claimed.
See [the full requirement matrix](../../AUTHENTICATION_SECURITY_POLICY.md).

Branded recovery email follow-up: full backend suite passed **81/81**, with **7/7**
focused template tests passing after the final logo file guard. Real PostgreSQL
integration remains **17/17**, rerun after adding first-name propagation. Template
checks cover palette parity, escaping, actual reset URL/expiry, plaintext fallback,
byte-identical logo/CID attachment, unsafe-input rejection and missing-logo fallback.
Resend requests are intercepted; no real recovery email or inbox-client rendering
is claimed. The original audit's frontend 14 checks/lint/build remain the latest
frontend results; this email-only change did not alter frontend code.

Password-reset audit follow-up (18 December): after the read-only findings and
user approval, all **74 backend tests**, **17 real PostgreSQL integration tests**
and **14 focused frontend/language tests** passed. Frontend lint/build passed;
build chunk warning and earlier full-suite footer mismatch remain separate.
The disposable PostgreSQL 19 server/database were created for this audit, bound
only to loopback and stopped after testing. Runtime Supabase was not used for
test accounts and `.env` was not repointed. The test runner's existing local-only
guard remains intact; TEST_DATABASE_URL was supplied only to the test process.

New checks prove exactly one winner for simultaneous token consumption, serialized
parallel issuance, persistent account cooldown, old-link invalidation, real HTTP
reset followed by new-password Login/old-password denial, audit rollback, expiry,
provider failure, generic database-failure response and separate Reset rate limits.
The new migration also applied on Supabase. Operational events now use fixed
codes only, and client recovery validation rejects bad inputs before fetching.
See [PASSWORD_RESET_SECURITY_AUDIT](../../PASSWORD_RESET_SECURITY_AUDIT.md) for the
full checklist, actual results, fixes and remaining in-process mail/browser limits.

Task 2 completion (18 December): a full backend run passed all 68 tests; after
final hardening and two additional HTTP checks, all 16 security/profile/file tests
passed. Checks cover reset hashing/expiry/one-time use, password mutation rollback
on audit failure, old credential-version denial, own-session management, private
profile defaults/publication/version conflicts, field forgery, role/owner denial,
storage traversal and audited attachment-only downloads. Mocks simulate transaction
rollback; real PostgreSQL integration tests were not run without optional `.env.test`.

The full frontend run executed 420 tests: 417 passed and 3 failed (known footer
copy, missing Retry translation, old fixture-profile workspace assertion). The
translation and workspace issues were corrected; language checks and the two
workspace checks passed afterward. A semantic main-region regression exposed by
the latter was fixed in RemoteProfilePage. New focused checks pass for removal-only
legacy key cleanup, no provider browser credential storage/mock users, backend
security calls, fragment-token-only reset and remote editor/security markup.
The old footer-copy failure remains open; the whole suite is not claimed green.
Final frontend lint/build results are recorded with the handover; large chunk
warning remains. Browser interaction/mobile acceptance is unrun due unavailable
Computer Use initialization.

Both new migrations applied on Supabase; regenerated Prisma Client and read-only
runtime connection passed (1 user in the final check). No remote test account or
profile was created. Private email configuration loads and the key format passes
a boolean-only check; this is not proof of provider/inbox delivery. The old running
backend returned health 200 but recovery 404, so restart is required to load the new
routes/environment before manual acceptance. See
[email setup](RECOVERY_EMAIL_SETUP.md) and
[Task 2 handover](../07-HANDOVER/MEMBER1_BACKEND_TASK2.md).

18 December, Task 2 part 11: all 38 focused frontend tests, lint and build passed
after enabling automatic sign-in following registration. Provider checks exercise
Register → Login → current-user and the profile destination, confirmed creation
with failed automatic Login, and duplicate-email rejection without a Login attempt.
Fallback confirmation has English/Arabic copy. No remote test data was written;
browser interaction acceptance remains pending.

18 December, Task 2 part 10: all 38 focused frontend tests pass across authApi,
serverSession, authSessionRendering, registrationApi, registrationApiRendering,
routeRendering and Google preview checks. Lint/build pass. Checks cover safe
account mapping, cookie transport, Login confirmation, refresh restoration, stale
responses, serialized Logout, failed revocation/retry, public access during checks
and explicit preview separation. Read-only runtime Supabase connection passed
(0 users); no remote records were inserted. A new frontend client/controller to
real HTTP/database journey is added to `backend/tests/integration/users.test.js`,
but was not executed: optional local `.env.test` is absent. This isolated test
configuration is not needed to run the remote-backed website. Do not change the
test target guards to permit the runtime remote database. Browser acceptance and
the earlier full-suite footer-copy failure remain unresolved. These checks do not
claim the full frontend or database suite is green in the current checkout.

### Initial Phase 2 backend checks — 17 December 2026

18 December frontend registration update: 30 focused tests pass across
registrationApi, registrationApiRendering, routeRendering, language and Google
completion. Checks include validation/no-request cases, safe payloads and outcomes,
duplicate/server errors, ambiguous network loss, abort/no retry, the actual Vite
proxy path, provider wiring and English/Arabic confirmation. Lint/build pass.
The full frontend run was not green: the pre-existing footer-copy mismatch remained,
and two new stale/missing auth/localization assertions were fixed then retested by
the focused run. Live browser checks were blocked by kernel-assets initialization
failure in both available Computer Use runtimes; SSR is not visual/keyboard/mobile
acceptance. No remote test records were created. Earlier backend counts below are
unchanged snapshots, not claims of rerunning backend tests for this frontend step.

Task 2 part 8: all 54 unit/HTTP and 11 local PostgreSQL tests pass. New session route
tests cover cookie-only identity, owner resolution, invalid session states, repeated
Logout, origins/transport and safe failures. A real HTTP/database journey verifies
Login → users/me → Logout → 401, independent sessions and suspended-account denial,
with full rollback. Existing Register/Login regressions pass after extracting shared
origin/HTTPS checks. No remote operation or browser/frontend change was performed.

Task 2 part 7: all 46 unit/HTTP tests and 10 local database tests pass. Login checks
cover cookie flags, simulated trusted HTTPS proxy behavior, token replacement,
failed/inactive credentials, origins, malformed JSON, fixed-window throttling,
forwarded-IP spoof rejection under default settings and safe storage errors.
The integration flow verifies persisted cookies, rotation/revocation and rollback.
Auth-table metadata checks verify RLS, no browser policies and revoked grants.
The three reviewed session/security migrations were applied to Supabase after
local verification. Remote read-only checks confirmed backend connectivity, zero
account/session rows, RLS and denied anon/authenticated privileges. No remote
credential/session test writes or live browser acceptance were performed.

Task 2 part 6: all 39 unit/HTTP tests and 8 local PostgreSQL tests pass. The new
Session migration was applied only by guarded local-test setup. Unit checks cover
token/hash generation, invalid input, inactivity/absolute expiry, conditional
activity updates, revocation and storage failures. Integration checks verify actual
hash-only persistence, token-specific revocation, expiry/inactivity and suspended
accounts; all account/session writes roll back. No remote migration, cookies or
Login/session HTTP journey is claimed. Earlier counts below are historical snapshots.

Task 2 part 5 adds credential-check tests for invalid input, safe normalized account
responses, missing/wrong/inactive accounts, role/verification preservation and
operational failures. The local PostgreSQL test checks real persisted credentials,
unchanged records after login and denied suspension, then rolls back all writes.
No Login HTTP endpoint or session behavior is tested/claimed by this increment.
All 32 unit/HTTP tests and 6 local PostgreSQL integration tests passed.

Task 2 part 4 update: all 27 unit/HTTP tests and 5 local PostgreSQL tests pass.
Register route checks use real HTTP requests for success, validation, duplicate
conflicts, sanitized errors, JSON parsing, content type/encoding and body limits.
The HTTP-to-PostgreSQL integration test creates and rereads one fictional account,
checks a normalized duplicate and rolls back all writes. No test targets Supabase.
Login and browser integration remain pending. Counts below are earlier snapshots.

Task 2 incremental update: `npm test` now passes 22 unit/HTTP tests, including
registration validation, frontend/backend email parity, scrypt verification and
registration service early rejection/duplicate/error checks. `npm run test:db`
passes 4 local PostgreSQL tests. The new service persistence checks verify Student
and Client defaults, hashed credentials, safe returned fields, consent timestamps,
unchanged duplicate accounts and a real unique conflict after a simulated stale
lookup. Transactions roll back and target guards still exclude Supabase. This
does not test an HTTP Register/Login workflow; those endpoints remain pending.
The counts below describe the earlier Task 1 snapshot.

From `backend/`, `npm test` runs 4 database-independent tests for seed roles,
development seed target restrictions, salted password hashing and test database
target restrictions. All passed. `npm run test:db:setup` creates/reuses the local
`miu_freelance_test` database and applies committed migrations; it does not reset
data or run seed scripts. It requires `.env.test`, copied from the committed
`.env.test.example`, with a local `TEST_DATABASE_URL`.

`npm run test:db` runs 2 PostgreSQL integration tests for User persistence,
separate account/verification status and duplicate email rejection. Both passed.
Writes use unique fictional emails and transactions that roll back; the tests
perform no global deletes. Target checks reject development/remote databases
before importing Prisma. Final read-only verification found 3 development users
and 0 test users. See [backend instructions](../../backend/README.md#separate-test-database).
Authentication API, authorization and browser integration tests remain pending;
these database checks do not claim those workflows are implemented.

### Current preview validation — 27 November 2026

`src/tests/localAuthStore.test.js` checks reconstruction after reload, stable IDs,
duplicate emails, password verification, absence of plaintext persisted passwords,
preloaded committee role sign-in, saved status changes/audits,
recovery persistence, unavailable/corrupt/full storage, saved public profile shells
and legacy profile migration. Profile storage tests still enforce ownership and
account-controlled field protection. Route/localization tests require truthful
persistence/session notices and permit explicit local-preview disclosures. The
current 384-test run has 383 passing tests and one pre-existing footer-copy
assertion failure (`Community Guidelines` versus the rendered `Safety & Trust`).
Lint and build pass; the build retains its existing chunk-size advisory.
Interactive Super Admin preview checks were performed in the browser, including
search, notifications, profile menu, committee inspection, review decisions,
listing moderation, settings validation/audit updates and viewport overflow.

## 1. Purpose

18 December immediate-feedback follow-up: `profileResponsiveness.test.js` covers
deferred responses, shared read deduplication, freshness and stale refresh,
authorization invalidation, bounded/session-scoped cache state, committed-write
versus stale-read races, immediate action/rollback/retry, latest intent,
unmount cleanup, preloading, serialized independent switches and owner-only
profile previews separated from confirmed writes. SSR checks verify prepared
student/client pages and editors render original content without a loading
replacement and retain original settings cards. The focused 55-test run passed;
the final editor refresh change passed 12 relevant checks. Auth/registration
fixtures now explicitly expect the protected post-confirmation prefetch GET.
Lint/build passed. Browser clicks under throttling, offline transitions, mobile
and assistive-technology checks remain separate and unverified. The full-suite
footer/Google-copy failures are documented in the Task 5 handover.

Ensure that frontend workflows are usable, consistent, responsive, and aligned with SRS v1.1.

Production backend and integration testing will be expanded during later development.

## 2. Testing Levels

From `frontend/`, run `npm.cmd test` to discover all Node test files recursively,
including shared UI and public-page tests. Tests run sequentially to avoid
competing Vite test servers; middleware-only test servers disable HMR. New test
files do not require a package-script update. Use `npm.cmd run lint` and
`npm.cmd run build` for the remaining automated checks.

### Component Testing

Chatbot feature-local tests cover canned topic matching/priority and fallback,
blank and 500-character input boundaries, immutable message history, logout/expiry/
account-switch cleanup, active-role visibility, safe text rendering and one global
App widget across public/auth/application/admin/standalone routes. Tests use the
existing Node model tests and Vite SSR conventions. Browser open/minimize/reopen,
route persistence, focus/Escape, live announcements and mobile/zoom checks must be
recorded separately; static markup and state tests are not browser acceptance.
Test reusable controls, validation states, and common UI behavior.

### Feature Testing
Test marketplace, profiles, authentication, dashboard, and administration interactions.

Delivery model/store/render checks cover both source lifecycles, verified assigned
student submission, client revision/acceptance, stale review rejection, wrong-role/
foreign/inactive denial, awaiting-payment blocking, text/sample validation,
immutable handover history, idempotent confirmations, completed workspace locking,
list/status/timeline updates and unchanged agreed terms. Native dialog/keyboard/
mobile/screen-reader/visual checks remain deferred rather than passed.

Workspace model/store/render tests cover both order sources, active participant
reads/writes, foreign-role denial, requirements permissions and stale versions,
safe attachment allowlists, text limits/escaping, idempotent message sends,
terminal-state rejection, per-order isolation, immutable snapshots, equal-time
activity ordering and unchanged order terms/status. Native tab/focus/keyboard,
screen-reader/mobile and visual checks remain deferred, not passed.

Order-list model/render checks cover ownership before joins/aggregation, wrong-role
and inactive/expired denial, pending-owner access, combined search/status/source,
stable sorts, immutable source order, safe EGP summation, missing metadata, saved
service titles, live service-order insertion, role-specific detail return links
and suppression of stale cards/counts in loading/error views. Browser checks are
deferred separately; automated rendering is not keyboard/visual acceptance.

Service ordering tests cover approved client access, current published services,
package/extra membership, duplicate extras, integer-cent totals, safe delivery
arithmetic, stale price/scope/removal rejection, request idempotency, immutable
terms, participant-only summaries and immediate listing commitment guards. Project
order behavior remains in regression coverage. These do not verify actual native
dialog focus/keyboard behavior or replace deferred browser acceptance.

Student service-management model/store/route checks cover owned-only access,
field/package/extra validation, immutable snapshots, duplicate creation prevention,
private drafts, verification gates, lifecycle transitions, linked-order safeguards,
ID allowlisting and live catalogue/detail updates. Complete drafts are required;
incomplete form persistence is not implemented. Browser/keyboard/dialog-focus and
responsive visual checks remain deferred, not passed, per the team lead's request.

Service catalogue model/render tests cover published-only visibility, combined
filters, non-overlapping price boundaries, consistent starting-package price and
delivery, missing-price sorting, stable source order, public-shell landmarks,
escaped content and loading/error/empty presentations. Browser interactions,
mobile filter disclosure and visual acceptance remain separate manual checks.

Service-detail model/render tests cover public published-only lookup, matching
packages/extras, catalogue/detail starting-price consistency, unavailable records,
missing package/provider metadata, unique comparison header/cell associations,
loading/error suppression, escaping, hidden dynamic navigation and unchanged
order snapshots. Live table-scroll, keyboard and mobile review remain pending.

Super Admin governance model tests cover review decisions and audit atomicity,
reasonless/invalid transitions, queue-count updates, cross-domain search,
moderation overrides, platform-setting validation, and role/status options.
Localization and route-rendering tests check the administrative header's language
control, direct `/SuperAdmin` routes, and translated interface copy. Headless
browser checks cover the live search/notification/profile controls, committee
inspection, reason-required decisions, moderation, settings validation/audit,
reports, empty/error recovery and viewport overflow; browser results must be
recorded separately from automated model/SSR checks.

### Integration Testing
Verify that modules work together through shared mock data and routing.

Checkout/order integration regressions exercise service order creation, checkout
lookup/rendering, initial demo funding, atomic receipt/status publication, live
workspace/order-list/payment-view status, delivery and acceptance/completion.
They also cover saved terms after listing removal, invalid/foreign orders,
failure/cancellation without mutation and funding retries after completion.
Sidebar route tests cover role-specific Orders links, owner-only student profile
navigation and rejection of anonymous/wrong-role access. The existing Admin
fixture is tested through reset, ordinary credential login and the protected
`/admin` route, including ordinary-user and inactive-session denial. These are
model/store/SSR checks; they do not establish browser keyboard, mobile, focus or
screen-reader acceptance.

### End-to-End Scenario Testing
Walk through complete user journeys.

### Visual Testing
Compare implemented screens against approved Figma frames.

### Accessibility Testing
Verify keyboard, focus, labels, and relevant assistive technology behavior.

## 3. Required Phase 1 Scenarios

| Scenario | Expected Demonstration |
|---|---|
| Visitor registration | Student/client registration form |
| Committee registration restriction | Committee cannot sign up |
| Student verification | Simulated face and MIU ID process |
| External client verification | Simulated government ID process |
| Project posting | Client creates a project |
| Proposal submission | Student submits a proposal |
| Proposal comparison | Client reviews/selects a proposal |
| Student proposal management | Student lists only owned offers, edits eligible terms, withdraws with confirmation and sees client/order updates |
| Service publishing | Student creates a service package |
| Service ordering | Client selects and orders a service |
| Delivery | Student submits work |
| Revision | Client requests a revision |
| Review | Eligible user submits feedback |
| Payment | Sandbox checkout outcome |
| Escrow | Simulated escrow status |
| Admin | Committee provisioning remains a requirement; the current preview omits creation |
| Verification Committee | Reviews an identity case |
| Marketplace Operations | Reviews reported content |
| Finance Committee | Reviews a sandbox transaction |
| Support Committee | Handles a support/dispute case |
| AI Quality Committee | Reviews mock AI feedback |

## 4. Form Validation Testing

For each form:
- Missing required fields
- Invalid formats
- Invalid numbers
- Invalid dates
- Long input
- Disabled submission
- Error messages
- Successful submission
- Cancel/retry behavior

## 5. Role and Permission Testing

Test that:
- Visitors cannot access protected actions.
- Students cannot access client-only actions.
- Clients cannot access student-only actions.
- Committee members cannot register publicly.
- Each committee sees only authorized workspaces.
- Only Super Admin can manage committee accounts.
- Unauthorized order access is blocked in the mock UI.

Production security requires server-side testing later.

## 6. Responsive Testing

Test:
- Mobile
- Tablet
- Desktop

Focus on:
- Navigation
- Forms
- Search filters
- Cards
- Tables
- Dashboards
- Dialogs
- Checkout summaries
- Admin case queues

## 7. Accessibility Testing

Verify:
- Keyboard operation
- Focus visibility
- Semantic controls
- Form labels
- Screen-reader-friendly feedback where relevant
- Contrast
- Non-color status indicators
- Accessible dialogs

Target SRS NFR-02.

## 8. Error and Recovery Testing

Test:
- Invalid login simulation
- Expired mock session
- Missing project/service
- Empty results
- Failed upload
- Verification retry
- Failed sandbox payment
- Invalid proposal
- Permission denied
- Missing committee case

## 9. AI and Payment Transparency

Confirm that:
- Mock AI output is not described as production AI.
- Verification does not claim real biometric validation.
- Payment forms do not process actual money.
- Escrow records remain simulated.
- No sensitive real documents are required for a demo.

## 10. Requirement Traceability

Record testing against SRS identifiers.

Suggested tracking table:

| Requirement ID | Screen/Module | Test Case | Result |
|---|---|---|---|
| FR-S05 | Proposal Form | Valid simulated submission, eligibility, fields, fictional attachments, duplicate prevention, and confirmation rendering | Automated checks passed 23 October 2026; browser/visual review pending |
| FR-C09 | Checkout | Simulated funding | Not tested |
| FR-A04 | Committee Accounts | Create committee account | Not implemented in current preview; requirement retained |
| NFR-03 | All pages | Responsive check | Not tested |
| NFR-10 | Payments | Sandbox-only behavior | Not tested |

Update results only after running tests.

## 11. Definition of Done

A feature is ready when:
- Required interactions work.
- UI matches approved design.
- Validation is present.
- Relevant empty/loading/error states work.
- Role restrictions behave correctly.
- Applicable tests have passed.
- Documentation is updated.

## 12. Final Review

Before the Phase 1 discussion:
- Verify required SRS sections.
- Verify all prototype entries.
- Review key user flows.
- Capture screenshots.
- Check known limitations.
- Rehearse the demonstration.
- Prepare fallback screenshots if necessary.

## Related Documents

### Member 2 integration review — 24 October 2026

`frontend/src/tests/marketplaceIntegration.test.js` covers the default-store project-to-proposal-to-order and service-to-order handoffs through rendered routes, including discovery updates, copied terms, duplicate protection, privacy and unpaid delivery guards. `marketplaceContrast.test.js` checks disclosure text and hero-focus colors mathematically. See the [M2 integration report](../07-HANDOVER/M2_MARKETPLACE_INTEGRATION_2026-10-24.md) for scope, fixes, routes and unrun browser/mobile/keyboard/screen-reader acceptance. Static SSR results do not substitute for those checks.

- [SRS](../01-PROJECT/SRS.md)
- [User Flows](../02-REQUIREMENTS/USER_FLOWS.md)
- [Pages and Routes](../03-DESIGN/PAGES_AND_ROUTES.md)
