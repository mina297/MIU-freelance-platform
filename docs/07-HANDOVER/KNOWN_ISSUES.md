---
title: Known Issues and Open Decisions
type: handover
status: active
tags: [MIU, issues, decisions]
---

# MIU Freelance Platform — Known Issues and Open Decisions

## Final QA audit — 25 December 2026 — current

See the [QA report](QA_REPORT_2026-12-25.md): 28 defects were found, fixed and retested.
Still open:

- BR-06 is not enforced: unverified accounts can use marketplace actions.
- Four committee pages are placeholders. Admin committees, permissions, review queue,
  audit log and settings are a local preview; case assignment is available only by API.
- Support tickets and AI/Quality cases have no backend.
- Real Stripe checkout needs test keys, and Google sign-in needs its allowed origin.
- `backend/.env` must point `sslrootcert` to an existing certificate; use
  `certs/supabase-ca.crt` when running from `backend/`.

## Member 1 provider/policy follow-up — current

Groq chatbot/participant translation integration is implemented but awaits the
user's API key/model for live inference. Mail outbox, independent email/in-app
channels, unread-message reminders, MIU-connected client declaration and the
approved three-attempt/30-day evidence policy are implemented. Both migrations
are deployed. Earlier OD-18/OD-19 and statements that all notification delivery
is unimplemented are superseded by
[the latest handover](MEMBER1_PROVIDERS_AND_POLICY.md). The user confirmed the
recovery email reached their inbox; reset-link use/password change remains
user-operated. No actual biometric provider/real evidence handling is enabled.
Other event producers/deadline reminders, mail webhooks, real Groq acceptance
and a full native-device/screen-reader review remain outside validated results.

## Phase 2 Member 1 Task 6 — 18 December 2026

Participant messages/private uploads and in-app notifications/unread/preferences
are implemented; see [Task 6 handover](MEMBER1_BACKEND_TASK6.md). Older claims
that no conversation endpoint exists are superseded for existing order
participants only; unsolicited pre-order contact is not implemented.

External AI/translation, email/reminder workers, other event producers,
automatic upload expiry and malware scanning remain unavailable. Remote
delivery history is displayed; delivery action forms/checkout remain M2/M3
integrations. M3 dashboard wiring and M2 BR-06 gates are not certified complete
by this work. Shared-module review is pending. Tests used fictional local
accounts only; see DATABASE_ACCESS.md for shared migration state.

## Identity verification backend — 18 December 2026

### Latest frontend and isolated-journey follow-up

The three verification routes now render their actual feature screens, not
placeholders. Local signed-in browser acceptance covered consent/framing
validation, student/client submission, temporary client-path disclosure,
unassigned-reviewer isolation, assigned review, mandatory decision/reason,
resubmission and preserved attempts, rejection, escalation and final admin
approval. The applicant's committee route is denied. At 390px the verification
form/status/reviewer detail fit without horizontal overflow; Arabic status is
RTL and translated. Loading-error, unavailable and retry states were exercised.
No camera or real documents were used. No page layout or CSS was changed in
this follow-up.

The five verification lint findings were fixed by separating user-triggered
loading changes from asynchronous response callbacks, removing redundant
keyed-detail resets and moving date formatting to the model. Frontend focused
tests pass 11/11; lint and build pass (existing chunk-size advisory remains).
Backend focused verification/provider/case tests pass 29/29. The database
integration run passes 34/34, including a new guard that proves unrelated
rate-limit records survive fixture aging and cleanup.

Older auth integration hooks used whole-table rate-limit deletion; those hooks
now track and clean only their process's keys with a per-process secret shared
by its app instances. Test aging/inspection is scoped to the same keys. No
security policy or production rate-limit behavior changed. The browser journey
creates its own unique fixtures and does not require clearing existing cases
or resetting everyone's verification status.

After the user authorized activation, the verification migration was applied
successfully to Supabase on 18 December 2026. Verification was the only pending
local migration; existing financial migrations were preserved. Post-deploy
checks confirmed completed history, indexes, RLS and no direct browser-role
SELECT grants. A read-only status-service call against Supabase succeeded with
`simulated: true`; backend health was 200 and anonymous status access was 401.
No account statuses, submissions or runtime `.env` were changed. Previous
“Verification is not available yet” screens can retry/reload. An authenticated
Supabase browser submission was not performed; browser acceptance above used
the isolated local test DB.
Real identity-provider processing, BR-06 marketplace wiring, notifications and
the open policy decisions below remain pending. The older paragraph below
describes the earlier backend-only milestone and is superseded by this update.

Backend implemented with simulated evidence only (submission, attempt history, one active
case per user enforced by the database, committee review through Member 3's case system,
escalation, audited evidence access, BR-06 eligibility helper). Isolated PostgreSQL
integration now passes 32/32 including 10 verification tests; backend unit run 378 of 379
passed in one run (one slow hashing test hit the 30 s limit and passed alone, 15/15).
Not done: the three frontend screens (`/verify`, `/verify/pending`,
`/committee/verification` still show placeholders; design needs approval), BR-06 is **not
enforced** by any marketplace route until Member 2 wires `requireVerified`, applicant
notifications. The Supabase migration and frontend placeholders mentioned in
this historical milestone are resolved by the newer sections above. The integration database
(`miu_freelance_test`, `127.0.0.1:55436`) had to be recreated because it was absent; three
existing integration tests were corrected for the faster login's `$queryRaw`. Open
decisions OD-18 to OD-20 below. See
[Member 1 verification](MEMBER1_BACKEND_VERIFICATION.md).

## Task 5 final acceptance — 18 December 2026

The previously pending local real-database and signed-in browser checks below
are completed for Task 5. Isolated PostgreSQL integration passed 22/22,
including durable profile/preferences/image storage across backend restart.
Browser checks confirmed client preference restoration, account separation,
photo-picker stability, saved profile/portfolio images and a five-second save
failure with immediate preview, rollback, error and successful retry.

Remaining limitations: first uncached access needs network/session checks;
the frontend broad suite has two existing footer/Google-signup copy failures
(460/462 passed); build retains its large-chunk advisory. At 390px the original
account-settings panel horizontally overflows, while the profile fits. Its CSS
and layout were preserved at the user's explicit request. Real-device and full
assistive-technology acceptance remain unperformed. Notifications/messaging
delivery, financial operations and account deletion remain other task scopes.
The client-contact guard is ready for Task 6; no conversation endpoint is claimed.
See [Task 5](MEMBER1_BACKEND_TASK5.md).

## Immediate feedback and cached profile entry — 18 December 2026

M1 profile/settings/portfolio actions now support immediate display, confirmed
rollback and explicit retry. Sign-in and existing-link hover/focus preload
resources; a bounded session-scoped memory cache removes repeated successful
reads and retains already loaded content during background refresh. Initial
uncached loads still require the network; this is not an offline mode or a
performance guarantee for other members' routes. No page redesign/CSS changes.
55 focused tests plus the final 12-check editor refresh run passed; lint/build
passed. Real throttled-browser acceptance remains pending. The last broad run's
two new request-count fixtures were updated/retested successfully; the existing
footer and Google-signup copy failures remain. See [Task 5](MEMBER1_BACKEND_TASK5.md).

## Task 5 profile/upload acceptance — 18 December 2026

File selection no longer triggers a whole-route loading replacement during normal
session revalidation. Remote student/client edits, account photos, publication and
language/appearance preferences are connected. Signed-in browser upload, mobile,
keyboard/screen-reader and real PostgreSQL restart-persistence acceptance remain
pending; no test targeted real account records. Remote notifications, payments
and account deletion remain unavailable. See [Task 5](MEMBER1_BACKEND_TASK5.md).
The Task 5 frontend full run passed 440/442; unchanged footer and Google-signup
copy assertions failed. Focused profile/session/portfolio and route checks passed;
lint and build passed. Details are in the handover, without claiming a green full
frontend suite.

## Authentication policy implementation — 18 December 2026

Shared PostgreSQL rate-limit buckets now replace the earlier process-local IP
limiter. Forgot's normalized-identifier cooldown returns generic 429 with Retry-After
for known and unknown addresses. Login failures use a rolling email/IP budget plus
an IP request budget; Register has its requested five/IP limit. Counter state is
HMAC-pseudonymized and protected from browser database roles. The required shared
secret is configured privately; restart the backend after updating.
Remaining boundaries: shared NATs share IP quotas; actual production proxy topology,
live browser/mobile acceptance and real inbox delivery are unverified. Durable mail
dispatch remains separate. Frontend cooldowns reset on remount but server limits
remain effective. See [the policy](../../AUTHENTICATION_SECURITY_POLICY.md).

## Password reset audit follow-up — 18 December 2026

The earlier multi-link and per-account throttling gaps are fixed: issuance consumes
prior links atomically, enforces a persistent 60-second account cooldown, and has
a database partial unique index. Fixed operational events now capture dispatch or
provider failure without secrets; a synchronous database-initialization error is
also caught. Frontend validation precedes fetch. Real PostgreSQL concurrency and
full HTTP reset/Login acceptance now pass in an isolated disposable database.
The runtime site remains on Supabase. See
[the audit report](../../PASSWORD_RESET_SECURITY_AUDIT.md) for 74 backend, 17 database
and 14 focused frontend test results. Live inbox/browser acceptance, durable mail
dispatch, retention cleanup and distributed IP quotas remain explicit limitations.

## Task 2 completion boundaries — 18 December 2026

The [Task 2 handover](MEMBER1_BACKEND_TASK2.md) supersedes the previous recovery and
local-profile limitations below. Account/profile routes now use Supabase-backed
APIs without mock/browser fallback. Old account/profile browser keys are removed,
not migrated. Recovery, current-password change and all-session sign-out are
implemented. Resend configuration is present privately, but no real delivery test
has been performed by the agent. The old running backend needed restart because
its recovery route returned 404; new code and environment require a fresh process.

Mail dispatch is initially in-process, not a durable outbox; distributed/account
abuse controls and delivery operations are still production rollout work. Private
file access is an owner-default interface, not a complete upload pipeline. Avatar,
portfolio, notification/preference settings and shared profile history remain
future integrations; former demo panels do not pretend to save remote data.
Marketplace/help/finance demos and language/theme persistence were outside scope.
See [Testing Strategy](../05-DEVELOPMENT/TESTING_STRATEGY.md) for actual checks.

## Incremental server authentication — 18 December 2026

Email Register, Login, session restoration and Logout now use Express with the
configured Supabase database. Registration now automatically signs in and opens
`/profile` after confirming the cookie session. If only creation succeeds, it shows
a saved-account confirmation and manual Sign in link instead of retrying creation.
Ordinary Login no longer accepts browser fixture accounts. Google completion stays
an explicit preview and revokes the server cookie first. Secure recovery/password
changes and administration of saved accounts remain unavailable. Profiles,
portfolios and marketplace data still use prototype stores; server accounts are
not automatically synchronized to local admin directories.

The known footer-copy test below still fails in the full frontend suite; no footer
source or assertion was changed by this authentication task. Focused authentication
checks (38 tests), lint and build pass. The read-only Supabase connection passed
with 0 users. A new HTTP/database integration check is unrun because the optional
isolated `.env.test` is absent; running the website does not require that file or
local PostgreSQL. No remote test records were created. Manual browser/mobile/
keyboard acceptance is pending because both Computer Use runtimes failed to start
with a missing kernel-assets path. No backend credentials are needed in the frontend.

## Public footer test mismatch — 26 November 2026

The full automated run during the profile workspace update flags
`components/navigation/publicShell.test.js`'s footer-copy check: it still expects
Community Guidelines, while the current `publicShellContent.js` Support group
contains Safety & Trust, Help Center and Contact Us. These footer files were not
changed by the profile task. Reconcile the approved footer inventory and its
assertion in a separate update; the profile work does not add a policy page.

## Local account persistence — 26 November 2026

Accounts, saved profiles/portfolios, registration settings and account audits now
persist on the same browser/origin. Sessions and onboarding drafts do not. Account
data lost before this change cannot be recovered; available legacy profile tab
data migrates. There is no cross-device sync or production authentication. All
demo seed credentials are public; recovery remains an unverified simulation.
Browser data and role checks can be altered locally. Concurrent account writes
reject stale snapshots rather than overwrite them; other tabs do not live-refresh
their already rendered session/directory. Committee workflows remain placeholders.
Marketplace data persistence is outside this increment. Clearing site data removes
local accounts/profiles. Browser keyboard/mobile acceptance remains separate from
automated store and server-rendered UI checks.

## Order delivery increment — 24 October 2026

Automated verification: all 230 tests, ESLint and production build passed. The
local order URL responds HTTP 200; actual dialog/keyboard/mobile acceptance is
still deferred. No browser interaction or screen-reader verification is claimed.

Submission, revision requests, resubmission and confirmed acceptance/completion
are implemented for eligible existing orders, with role/verification/current-status
and latest-delivery checks plus retry prevention. Awaiting-payment/funded orders
cannot start delivery here; activation/payment remains a separate integration.
Completion releases no money or escrow. Samples are metadata only. Automatic
completion, revision limits/deadlines, dispute settlement and review integration
remain undecided or separate work. Browser/dialog-focus/mobile/keyboard/visual
acceptance remains deferred; the documented bundle-size warning is outstanding.

## Order workspace increment — 24 October 2026

Automated verification: all 223 tests, ESLint and production build passed. The
local order URL responds HTTP 200; browser interaction acceptance is still
deferred and must not be inferred from that response or static render tests.

Both order views now include shared participant-only requirements, messages and
recorded activity. Live authorization/state checks, versioned client notes and
message retry guards are implemented. Sample attachments have no real files,
uploads/downloads or notifications. Requirements are coordination notes only;
status/price/scope/funding/deadlines are not changed. Terminal orders retain history
but disallow writes; delivered/disputed notes are also read-only in this demo.
Delivery/revisions/completion, milestone management and financial flows remain
separate increments. The timeline does not infer payment history or percentages.
Manual browser/keyboard/tab/focus, responsive, screen-reader and visual acceptance
remain deferred at Mina's request. The bundle-size warning remains outstanding.

## Order lists increment — 24 October 2026

Automated verification: all 216 tests, ESLint and production build passed. The
focused live-insertion test also passed for both project acceptance and service
confirmation. Both local list URLs respond HTTP 200; interactive acceptance is
still deferred and must not be inferred from document delivery.

Student/client order lists are connected to live orderStore snapshots with
ownership-first filtering and metrics, safe title/counterpart fallbacks and links
to protected summaries. Agreed-value metrics include all own orders/all statuses;
they are not spending, earnings, payment or escrow values. Existing orders remain
viewable for pending verification. No list action changes order status. Workspace,
delivery and payment/escrow interactions remain future work. Manual browser,
keyboard, mobile/visual and screen-reader checks remain explicitly deferred.
The previously documented JavaScript bundle-size warning remains outstanding.

## Service ordering increment — 24 October 2026

Automated verification: all 211 tests, ESLint and production build passed for the
ordering increment. Browser interaction checks remain pending, not passed.

Client service configuration and confirmed order creation are connected, including
EGP/delivery calculation, stale-term rejection and duplicate-request prevention.
Service-order summaries are participant-only and preserve copied terms; legacy
fixtures explicitly lack historical snapshots. New orders await payment and block
linked service editing/removal without cancelling, repricing or pausing orders.
Service checkout/payment simulation, funding, lists, full workspace/delivery and
production persistence/authentication remain unimplemented. All-client approved
verification is a conservative demo restriction pending the origin contract.
Manual browser/mobile/keyboard/dialog-focus acceptance remains deferred as requested.
The JavaScript bundle-size warning remains a performance follow-up, not suppressed.

## Student service management increment — 24 October 2026

Automated verification: all 203 tests, ESLint and the production build passed.
The local `/student/services` route responds HTTP 200; this is not interactive
browser evidence. Changes remain subject to the final deferred acceptance pass.

Owned service management, package/extra editing, private preview, complete draft
saving and confirmed publish/pause/remove actions are implemented in frontend
memory. Verification gates publication/public edits. Any linked service order
conservatively blocks editing/removal; pause preserves all order terms. This is a
demo safeguard, not an approved final cancellation/historical-pricing policy.
Partial draft persistence, portfolio editing, service ordering and checkout remain
unimplemented. Public catalogue/details consume live serviceStore snapshots and
hide unpublished listings. Manual browser, mobile, keyboard, dialog focus and
visual review are explicitly deferred at Mina's request until his feature work is
finished; automated checks must not be presented as completing those checks.
The previously documented >500 kB JavaScript bundle warning remains outstanding.

## Service detail increment — 24 October 2026

Public published-service details and package/extra comparison are now connected
from `/services`. Draft/paused/missing listings do not expose detail content.
No order or payment actions occur. Full profiles/portfolio/reviews, package/extra
selection and service checkout remain separate tasks. Actual keyboard/table-scroll,
screen-reader and mobile/desktop visual acceptance remain unverified.
All 196 automated tests, ESLint and production build passed for this increment.
The local detail URL responded HTTP 200; this is not browser acceptance evidence.
The production build succeeds but now warns that the main JavaScript chunk exceeds
500 kB minified. Route-level code splitting should be considered in a focused
performance task; this warning is not suppressed or treated as a failed build.

## Services catalogue increment — 24 October 2026

`/services` now provides published fictional service discovery with combined
search/category/skill/starting-price filters, sorting and starting-package scope
previews. Shared public navigation, account state and other marketplace routes
are retained. All 193 tests, ESLint and production build passed for this increment.
Earlier references to `/services` as a placeholder are historical and superseded.
Service detail/profile navigation, publication/editing, selecting packages/extras
and ordering remain future tasks. Catalogue loading/error props are presentation
contracts, not evidence of a backend request. Keyboard interactions, disclosure
focus, mobile layout and visual approval still require browser acceptance.

## Student proposals integration verification — 24 October 2026

Local main `7f536c8` was integrated into `feat/m2-student-proposals` without
replacing Member 1's new homepage or the existing public/authentication layouts.
Both student list/edit routes and the current client proposal/order flows remain
connected. The route documentation conflict was resolved by retaining both notes.
All 188 automated tests, ESLint and the production build passed on the combined
working tree. The earlier 193-test result applied before retired homepage tests
were removed; it is not the integrated test count. Browser, keyboard, responsive
visual and dialog-focus acceptance checks remain pending. This verification does
not by itself mean the branch has been committed, pushed or merged into main.

## Homepage replacement integration — 24 October 2026

Member 1's new homepage replaces the retired Member 4 landing implementation.
Existing main-branch public pages, marketplace routes, role guards and demo session
controls are preserved. The homepage intentionally retains fictional independent
discovery examples; shared project/profile integration remains future work.
Automated integration checks do not verify live scroll animation, narrow-screen
appearance, native dialog focus restoration or keyboard interaction in a browser.
These manual acceptance checks remain pending before final UI approval.

## 1. Purpose

Track confirmed limitations, unresolved decisions, and verified bugs.

Do not confuse a planned feature with a software defect.

## 2. Issue Categories

- **Open Decision:** Requirement or implementation choice not finalized
- **Known Limitation:** Intentional current restriction
- **Verified Bug:** Reproduced incorrect behavior
- **Dependency:** Requires an external service or approval
- **Documentation Gap:** Information requiring completion

## 3. Current Known Limitations

**Student proposal management:** owned list, eligible editing and confirmed
withdrawal are demonstrated at `/student/proposals` and its `/:proposalId/edit`
route. The exact production edit cutoff remains undecided. The demo permits changes
only to submitted/shortlisted offers on open, uncommitted projects; editing requires
approved verification. Pending active students may withdraw an eligible own offer.
Undo/resubmission and persistent storage are not implemented. Browser focus,
confirmation, keyboard, responsive and account-switching acceptance remain pending.

The current Member 2 review status, manual acceptance steps and suggested PR text
are recorded in [Client proposals handover checklist](MEMBER2_CLIENT_PROPOSALS_REVIEW.md).

**Client proposal review:** incoming proposal review, filtering, sorting, up-to-three
comparison and reversible shortlisting are implemented in the demo. Student profile
navigation (FR-C06) and full order/checkout workflows remain pending. Confirmed
accept/reject and a participant-protected project-order summary are implemented.
Acceptance creates one demo order awaiting payment and selects its project;
live orders feed commitment safeguards. New submissions and decisions share proposalStore snapshots;
existing fixture-only query helpers are not reactive review adapters. Browser
interaction, comparison selection/keyboard checks, and mobile/desktop visual
acceptance remain unverified. Refresh restores the proposal fixtures.

**Project creation (24 October 2026):** `/client/projects/new` is a simulated
create/preview/publish flow with private saved drafts and owned-open-project editing.
`/client/projects` provides the client's list; `/client/projects/:projectId/edit`
resumes drafts or edits open briefs. Saved records reset on refresh; unsaved
form values reset on leaving or account switching. Confirmed close/cancel actions
are available for uncommitted owned projects; any linked project order or accepted
proposal blocks both actions. Funded/committed cancellation remains undecided.
Reopening and non-open editing are unavailable. The live orderStore now feeds
projectStore's commitment checks; future financial stores must preserve that integration.
The session contract lacks MIU/external
client origin, so publishing currently requires approved verification for all demo
clients. Nile Studio is the approved fictional test case. Browser interaction,
keyboard, and mobile/desktop visual acceptance for this new screen remain pending.

**24 October 2026 public integration:** the landing, About, full How It Works,
Terms/Privacy placeholders, and loading/error demos now have registered routes
using one shared public shell. Public navigation is session-aware and reuses the
existing AuthProvider; project/proposal layouts and guards are preserved. All 162
tests, lint and build passed. Approved translations and policy text are awaited
from the team. Browser checks could not start because the connected Windows
sandbox helper failed; keyboard, visual and actual screen-reader acceptance
remain unverified. Historical route-pending notes below are superseded by this
update and the current Pages and Routes snapshot.

<!-- prettier-ignore -->
| ID | Category | Description | Status |
|---|---|---|---|
| KL-01 | Known Limitation | Phase 1 authentication is planned as simulated frontend behavior. | Expected |
| KL-02 | Known Limitation | Real face/ID verification is outside Phase 1. | Expected |
| KL-03 | Known Limitation | AI interactions use planned/mock behavior during Phase 1. | Expected |
| KL-04 | Known Limitation | Real online payments and escrow are outside Phase 1. | Expected |
| KL-05 | Known Limitation | Capacitor mobile packaging is a later-phase goal. | Expected |
| KL-06 | Documentation Gap | SRS prototype screenshot placeholders need completed interface captures. | Pending |
| KL-07 | Known Limitation | Task 01 adds routing, role checks and in-memory demo sessions. `/projects` renders the public catalogue; other registered feature screens remain labeled placeholders, and other proposed routes and feature workflows are not implemented. See the current snapshot in Pages and Routes. | Expected |

These are scope limitations and documentation tasks, not verified software bugs.

**23 October 2026 preview update:** KL-07 describes the initial baseline. The
catalogue and Student/Client Dashboard previews now have React Router paths.
Dashboard authentication/role guards and dependent editor, proposal, service,
workspace, finance and profile modules remain unintegrated. Client entry points
show explicit integration notices. Figma provides four jobs and aggregate totals;
pagination exposes only the available records. See
[Client Dashboard](../06-MODULES/CLIENT_DASHBOARD.md) for the current scope.

## 4. Open Decisions

| ID    | Topic                 | Decision Needed                                                                                                                                                                                                                                                                      |
| ----- | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| OD-01 | Identity Provider     | Select approved identity-verification service.                                                                                                                                                                                                                                       |
| OD-02 | MIU Affiliation       | Define how university membership will be validated.                                                                                                                                                                                                                                  |
| OD-03 | Identity Retention    | Approve storage and deletion policy.                                                                                                                                                                                                                                                 |
| OD-04 | Payment Provider      | Select payment/sandbox integration.                                                                                                                                                                                                                                                  |
| OD-05 | Escrow                | Confirm legally appropriate custody and settlement model.                                                                                                                                                                                                                            |
| OD-06 | Platform Fees         | Define commission/fee structure.                                                                                                                                                                                                                                                     |
| OD-07 | Refund Authority      | Define approval thresholds and escalation rules.                                                                                                                                                                                                                                     |
| OD-08 | Proposal Budget       | Decide warning versus rejection for out-of-budget proposals.                                                                                                                                                                                                                         |
| OD-09 | Service Packages      | Finalize package limits and pricing constraints.                                                                                                                                                                                                                                     |
| OD-10 | Revisions             | Define revision limits and deadlines.                                                                                                                                                                                                                                                |
| OD-11 | AI Services           | Select matching, chatbot, and moderation services.                                                                                                                                                                                                                                   |
| OD-12 | Translation           | Select language/translation implementation.                                                                                                                                                                                                                                          |
| OD-13 | Branding              | Confirm permitted university branding and logo usage.                                                                                                                                                                                                                                |
| OD-14 | Hosting               | Approve deployment provider and environment.                                                                                                                                                                                                                                         |
| OD-15 | Permissions           | Finalize fine-grained committee authorization rules.                                                                                                                                                                                                                                 |
| OD-16 | Academic Deliverables | Confirm whether the complete working React frontend is mandatory for the Phase 1 discussion beyond SRS/prototypes.                                                                                                                                                                   |
| OD-17 | Public Policy Content | Supply and approve Terms and Privacy text, responsible owner and publication/version details against actual project practices. Member 4 pages are explicitly labeled placeholders; route integration remains with Member 1. Related unresolved decisions include OD-03 and OD-05–07. |
| OD-18 | Client Affiliation | Approve the account-origin method that distinguishes an MIU-connected client from an external one (FR-C02). **Interim, incomplete:** every client is currently asked for a government ID (flagged `provisional` in the API). No client is labelled external or MIU-connected and no verification claims MIU affiliation. |
| OD-19 | Verification Retries | Decide any limit on resubmissions, whether a rejected user may reapply on their own, and who may reopen a rejected case. Currently a reviewer must request each resubmission and there is no attempt limit. |
| OD-20 | Evidence Retention | Approve the identity-evidence retention period, storage and provider. Until then only simulated evidence exists, and BR-06 enforcement points are Member 2's to choose. |

**23 October 2026 — OD-12 presentation update:** Member 4's controlled
`components/navigation/LanguageSwitcher.jsx` is implemented using the existing
Select/Field. It has no built-in languages or translations and changes no
application state or document direction. Approved options/dictionaries,
Member 1's provider/state/header integration, and real translated RTL validation
remain pending. OD-12 is not resolved by this component. See the
[language-switcher contract](../03-DESIGN/UI_COMPONENTS.md#member-4--language-switcher-interface).

**23 October 2026 - repository comparison:** KL-07 records the earlier Task 01
snapshot. At fetched target `origin/main` (`b542108`), App mounts Member 1's
BrowserRouter, AuthProvider and AppRouter. Public projects/details and simulated
proposal submission plus mock authentication forms are implemented there; `/`
and `/services` remain placeholders. The How It Works section (`753d9f1`) is
already included in that target. This Member 4 branch still has the historical
catalogue-only App; no target source or routing is integrated by these
documentation edits. Public-page composition, language/provider integration,
approved policy text and final manual acceptance remain pending. See the
[Member 4 UI Handover](MEMBER4_UI_HANDOVER.md) for the baseline distinction.

## 5. Verified Bugs

### 24 October 2026 — merged UI review corrections

| ID | Issue | Resolution |
|---|---|---|
| VB-01 | The explicit `npm test` file list omitted shared UI/public-page tests. | Fixed: automatic Node test discovery; 161 tests passed through `npm.cmd test`. |
| VB-02 | Landing's loading status was nested inside its `aria-busy` region, which could defer the announcement. | Fixed: the atomic live status is a preceding sibling. Structural regression coverage passed; actual screen-reader behavior remains unverified. |
| VB-03 | Shared public links and home logos used document navigation for internal paths, clearing in-memory state when adopted inside the router. | Fixed: router-aware links for internal paths, with native behavior retained outside a router and for anchors/external/download/explicit-reload links. Router/basename rendering tests passed; browser interaction acceptance remains pending. |

Middleware-only Vite test servers disable HMR and the normal suite runs sequentially
to avoid competing test-server WebSocket listeners. Lint and the production build
passed. These corrections do not register public routes, supply translations, or
approve policy content; those known dependencies remain open.

### Bug Record Template

```markdown
### BUG-001 — Short Description

**Status:** Open
**Severity:** To be assessed
**Module:** Relevant module
**Environment:** Relevant environment

#### Steps to Reproduce

1. Step one
2. Step two

#### Expected Result

Describe expected behavior.

#### Actual Result

Describe observed behavior.

#### Related Requirements

SRS requirement IDs.

#### Proposed Resolution

Suggested action.

#### Verification

Not yet verified.
```

## 6. Decision Record Template

```markdown
### DEC-001 — Decision Title

**Date:** YYYY-MM-DD
**Status:** Proposed / Approved / Rejected
**Decision Owner:** To be assigned

#### Context

Why is the decision needed?

#### Options

List alternatives.

#### Decision

Record the approved choice.

#### Consequences

Explain affected features and documents.

#### Related Requirements

SRS requirement IDs.
```

## 7. Maintenance Rules

- Do not mark an issue fixed without verification.
- Do not treat proposed decisions as approved.
- Reference related pull requests where available.
- Update affected module documentation.
- Keep resolved issues traceable.
- Avoid recording secrets or private user information.

## 8. Landing page verification — 23 October 2026

P-01 now follows Figma “MIU Freelance desktop” (`8:2656`). `npm test` passed all 31 tests; `npm run build` and `npm run lint` passed. Browser checks covered desktop plus embedded 390px/768px responsive previews, hero/search wrapping, timeline and card layouts, local category filtering, no-match search and clear recovery, bookmark pressed state/status, job/profile modal previews, Escape close with focus restoration, and Post a Job navigation to client registration. Downloaded static assets loaded successfully; icon and avatar dimensions matched their design slots. The footer logo plate was corrected to 80×60 with contained original artwork.

The shared navigation is intentionally preserved rather than replaced by Figma's header. Landing jobs/profiles are fictional design examples with historical design dates, separate from the shared catalogue. Services still opens its existing placeholder. Full posting, profiles, support, approved policies, verification and reviews remain future module work. Native mobile-device, full assistive-technology and production accessibility audits remain unperformed.

### Subsequent landing motion update — 23 October 2026

The search typewriter/perimeter light, category card carousel and scroll-driven How it works timeline supersede the corresponding earlier visual checks. Automated scroll calculation and static rendering checks are included; live browser confirmation of scroll timing, depth animation, mobile swipe, focus behavior and reduced-motion switching remains pending because no browser surface was connected for this update. Earlier browser results above apply to the previous presentation only.

### Authentication presentation update — 23 October 2026

Rounded authentication forms and shorter prototype wording pass all 36 automated tests, lint and production build. Rendering checks retain required field labels and prototype/reset disclosures and reject visible "demo" wording. Live browser checks of the updated form spacing, mobile layout and focus appearance remain pending; no connected browser was available in this session.

## 9. Related Documents

### M5 integration correction — 24 October 2026

The M5 branch now includes uncommitted integration fixes: canonical Salma/Omar/Nile identities, isolated historical sample IDs, live completed-order review eligibility, duplicate protection, owner-only profile/portfolio writes, recoverable storage errors and shared accessible dialogs. Public profiles/help and protected edit/review routes are connected. This supersedes the earlier profile-ID/link blocker below. Reviews are memory-only; profile/portfolio/support data remains explicitly simulated sessionStorage data. Browser/mobile/screen-reader acceptance, runtime account-to-profile provisioning, student-to-client reviews and Member 3 finance/support workflows remain pending. See `frontend/src/features/profiles/MEMBER5_INTEGRATION.md`.

### Freelancer discovery profile dependency — 24 October 2026

The skills-matching page at `/recommendations` is a deterministic Phase 1 demonstration. Feedback remains local, and no AI model, trained personalization or production escalation endpoint is connected. End-to-end browser interaction and accessibility checks remain deferred along with the marketplace integration review. Member 5 profile identity alignment and Member 3 financial integration remain separate dependencies.

The public directory is based on published service providers. Full profile links remain deferred: cached Member 5 profile fixtures use different names for canonical `student_001`/`student_002` IDs. Reconcile identities before connecting profiles, reviews or availability. See [Freelancer Discovery](../06-MODULES/FREELANCER_DISCOVERY.md). Manual browser/mobile/keyboard/screen-reader acceptance remains unrun because no browser is connected. The earlier production chunk-size warning is resolved by separating application/vendor chunks, without reducing total initial JavaScript. Freelancer disclosure contrast and hero link focus colors were corrected. See the [M2 integration report](M2_MARKETPLACE_INTEGRATION_2026-10-24.md) for verification scope and remaining dependencies.

- [Project Scope](../01-PROJECT/PROJECT_SCOPE.md)
- [Development Roadmap](../01-PROJECT/DEVELOPMENT_ROADMAP.md)
- [Maintenance Guide](MAINTENANCE_GUIDE.md)
- [SRS](../01-PROJECT/SRS.md)
## Student Dashboard integration — 23 October 2026

The dashboard uses fictional Figma display records and direct frontend preview access.
The development switcher is separate from future authentication.
Order workspace, profile editor, full settings, support, service management and
financial history remain pending their owning modules. Earnings are aggregate
demo totals, not a withdrawable balance. See
[Student Dashboard limitations](../06-MODULES/STUDENT_DASHBOARD.md).
