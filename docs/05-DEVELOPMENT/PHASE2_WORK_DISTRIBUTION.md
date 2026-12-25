# Phase 2 — Backend and integrations

**Proposed team plan · Five roles, four active members · Team lead — Mina (Member 2)**

The first working demo should let a client publish a project, a student submit a proposal and the client accept it. Both accounts should see the same order after restarting the server. A second demo should create an order from a service package and extras. Both paths use the same order lifecycle.

The [roadmap](../01-PROJECT/DEVELOPMENT_ROADMAP.md) defines the planning scope. Confirm the instructor's deliverables and dates before assigning deadlines. The [architecture proposal](../04-ARCHITECTURE/SYSTEM_ARCHITECTURE.md) suggests Node.js, Express, PostgreSQL and Prisma. This plan assumes one backend application, one database and the existing React frontend.

## Workload and first pull requests

Following the [Phase 1 distribution](PHASE1_WORK_DISTRIBUTION.md), Members 1–3 lead the core workflows. Members 4 and 5 each deliver one small read-only API and connect it to an existing screen. The percentages estimate implementation effort for planning.

| Member | Workload | Backend ownership | First proposed branch |
| --- | --- | --- | --- |
| 1 | Heavy · 30% | Foundation, accounts, verification, profiles and communication | `feat/m1-backend-foundation` |
| 2 — Mina | Heavy · 30% | Both marketplaces, orders, reviews and integration | `feat/m2-projects-api` |
| 3 | Heavy · 30% | Super Admin, Client and Student dashboards, payments and support | `feat/m3-dashboard-api` |
| 4 — Mina (from 25 December 2026) | Very light · 5% | Public help content | `feat/m4-public-help` |
| 5 | Very light · 5% | Public student profile summary | `feat/m5-public-profile` |

M1–M3 own all migrations, authorization, writes, external integrations and committee decisions. M1 supplies a sample GET route and test setup. M4 and M5 can start with fictional response examples while the core team builds persistence. Neither small task blocks the order demos.

## Work by member

### Member 1 — Foundation, authentication and verification

1. Start the Express application, connect PostgreSQL through Prisma and provide a health check, example environment file, initial migration, fictional seed users and a test database setup. Publish the local setup commands first.
2. Implement student and client registration, login, logout, recovery, session checks and account security settings. Reject privileged public registration. Provide shared authorization checks, an audit writer and a protected file access interface.
3. Implement verification submission, status, resubmission and assigned reviewer decisions. Distinguish MIU credentials from external government ID. Use fictional evidence until privacy and provider decisions are approved.
4. Connect the account and verification screens. Supply M3 with restricted operations for provisioning, suspending and updating committee accounts.
5. Implement student and client profile editing, portfolio uploads, preferences and visibility checks. Supply M5 with a function returning only approved public student fields or a missing result. Test privacy here.
6. Build participant-only order messaging and attachments, notifications, unread counts and preferences. Prevent duplicate alerts on retries. Handle approved assistant and translation integrations with manual help available.

**Acceptance** — An outsider cannot read messages or download files. A suspended account loses access. A student cannot create an admin account. A reviewer cannot open another committee's evidence. An authorized decision updates eligibility and audit history together.

### Member 2 — Mina, marketplace and integration

1. Publish the shared category and skill identifiers. Implement project drafts, publishing, owner editing, discovery, filters and details. Connect the project catalogue and client project screens.
2. Implement proposal submission, editing, withdrawal, comparison, shortlisting, rejection and acceptance. Check eligibility, ownership and project state on every write.
3. Implement service management, publication, discovery, packages, extras and server-calculated quotes. Reject stale selections and ignore browser totals. Connect freelancer search and approved explainable skill matching to public profile data.
4. Own the order creation operation for both accepted proposals and quoted services. Preserve the agreed price, scope, parties, delivery terms and selected extras. Implement requirements, participant access, delivery, revision requests and acceptance.
5. Allow eligible participants to review completed work. Provide rating summaries to M1 and route moderation reports to Marketplace Operations. Implement that committee's decisions and escalation.
6. Coordinate order access with M1 and payment transitions with M3. Review cross-module pull requests and lead both end-to-end demos.

**Acceptance** — Replaying an acceptance creates one order. Conflicting decisions cannot leave a partially accepted proposal. Later listing edits cannot change agreed terms. An unrelated account cannot access an order.

### Member 3 — Finance, dashboards and administration

1. Build dashboard APIs only for **Super Admin, Client and Student**. Scope client and student summaries to their own records. Include committee account management and audit search in the Super Admin dashboard. Exclude all committee dashboard endpoints, summaries and screen integrations.
2. Implement EGP checkout, payment attempts, transaction history, earnings and escrow status. Use a test adapter until a sandbox is approved. Validate the payable amount against M2's order. Handle failed, duplicate and delayed payment events.
3. Implement Finance case review, approved sandbox actions and escalation. Connect payment history and checkout. Record final Super Admin decisions through the responsible module.
4. Connect support forms, tickets, disputes, replies and restricted evidence access through M1's file interface. Implement Support and Disputes decisions and escalation.
5. Implement AI and Quality review of reported recommendations, assistant replies and moderation flags. Preserve explanations from M1 and M2 and record human decisions.

**Acceptance** — Only the Super Admin can create committee accounts. Reviewers can access only assigned, authorized cases. A repeated provider event creates one financial result. A failed payment cannot start funded work. Dashboard totals reconcile with the recorded transactions. A finance reviewer cannot change committee permissions.

### Member 4 — Mina, public help content

**Ownership change, 25 December 2026** — Sama Mohamed implemented the Help Center work merged from `m4/public-help` and has since left the team. Mina is now responsible for its maintenance and any remaining Member 4 tasks in this plan.

1. Use M1's example to serve existing approved Help Center entries through the proposed `GET /api/v1/help/articles`. Start with a small static list in the supported languages.
2. Connect the existing Help Center list and handle an empty response. M3 owns ticket submission and staff tools.

**Acceptance** — A visitor can read the list without signing in. Test a populated list and an empty list. No database tables or editing tools are needed.

### Member 5 — Public student profile summary

1. Use M1's example for the proposed `GET /api/v1/students/:id/summary`. Return M1's prepared public summary unchanged or respond with 404 if unavailable. Use the supplied example data in tests.
2. Connect the existing student profile summary and its unavailable state. M1 owns privacy, editing and uploads. M2 calculates ratings.

**Acceptance** — A published student shows the supplied name, skills and rating summary. Test a published profile and a missing profile. Never query private account records directly.

## Integration sequence

| Milestone | Core work | Demo or check |
| --- | --- | --- |
| 1. Setup | M1 supplies the API template and test database. M2 drafts order and taxonomy contracts. M3 defines payment and audit events. | Run a clean setup and one test. M4 and M5 receive example responses. |
| 2. Marketplace | M1 connects sessions, eligibility and profiles. M2 builds projects, proposals and services. M3 connects the Super Admin, Client and Student dashboards. | Use separate accounts to publish and apply. Restart and check persistence. M4 and M5 demonstrate their two screens separately. |
| 3. Fulfilment | M2 creates both order types and handles reviews. M1 connects messages and alerts. M3 connects test payments and disputes. | Show both order paths, payment failure and success where applicable, revision, acceptance and review. Retry a request and test outsider access. |
| 4. Governance | M1 tests Verification. M2 tests Marketplace Operations. M3 tests Finance, Support and Disputes, and AI and Quality. | Use API tests for case assignment, denied cross-committee access, escalation and audit history. Mina records deferred integrations. |

## Shared contracts and review rules

- Start from the proposed [API contracts](../04-ARCHITECTURE/API_CONTRACTS.md) and [data models](../04-ARCHITECTURE/DATA_MODELS.md). Agree on IDs, status transitions, pagination, field errors and exact EGP amounts. Proposed storage uses integer piastres. Document conversion at the API boundary.
- M1 coordinates the migration sequence. Each author checks the latest main branch before generating a migration and verifies a clean install and an upgrade. Review shared schema changes with the consuming member.
- M2 validates service selections, owns order status and checks review eligibility. M3 records payment results and requests the corresponding order transition. Each operation must tolerate retries and recover consistently from partial failure.
- M3 owns common case assignment and escalation. Each committee owner enforces the permitted decision in their module and uses M1's audit writer. Record actor, target, reason, time and outcome without exposing sensitive evidence.
- Use focused branches from current main following the [Git workflow](GIT_WORKFLOW.md). M1 reviews M5's endpoint. M3 reviews M4's endpoint. Another core member reviews each shared contract. M1 or M3 reviews Mina's order changes. Mina coordinates merge order.

## Decisions for kickoff

- Confirm the stack, academic deadline, required integrations and team availability. Reassess workload after the first demo, especially M1's foundation work and M2's review load.
- Agree on proposal selection limits, verification gates, revision limits and cancellation rules. The [business rules](../02-REQUIREMENTS/BUSINESS_RULES.md) distinguish approved rules from proposals.
- Confirm project and service funding separately. The existing 50% service checkout is a frontend demonstration. Fees, refunds, releases and remaining payments require explicit decisions.
- Confirm file limits, identity evidence retention and approved test providers. Keep external identity, AI and payment integrations simulated and clearly labelled until approved. Exclude live funds and real identity documents from demonstrations.

## Definition of done

M4 and M5 submit their endpoint, example response, two focused tests and a screen check in English and Arabic. Record the checks in the pull request. The initial delivery ends after review fixes. Mina owns ongoing Member 4 maintenance and follow-up work.

For M1–M3, use the following checklist.

- [ ] Link the relevant [SRS requirements](../01-PROJECT/SRS.md) and [role permissions](../02-REQUIREMENTS/USER_ROLES_AND_PERMISSIONS.md). Document changed endpoints and any migration.
- [ ] For in-scope screens, demonstrate the React entry point, including loading, empty, validation and failure states in both supported languages where applicable. Verify committee case operations through API tests only.
- [ ] Test a successful operation, denied role, wrong owner, invalid input and duplicate or concurrent writes where relevant.
- [ ] Verify persistence after restart, audit sensitive actions and keep secrets and personal evidence out of logs and fixtures.
- [ ] Run the affected backend and frontend checks. Record pending checks, provider limitations and the reviewer in the pull request.
