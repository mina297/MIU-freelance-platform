# Member 2 — Marketplace API (projects, services, orders)

Owner: Member 2 (Mina). Assignment: [Phase 2 work distribution](../05-DEVELOPMENT/PHASE2_WORK_DISTRIBUTION.md).
Status: implemented in `backend/src/modules/`, unit-tested, and checked end-to-end against the shared Supabase database (18 December 2026). Payments, escrow and payouts belong to another module and are only referenced here.

All paths are under `/api/v1`. Money is sent and returned in EGP (strings or numbers with at most two decimals) and stored as integer piastres. Errors use the shared shape `{ "error": { "code", "message", "details" } }`.

## 1. Module map

| Module | Purpose | Requirements |
| --- | --- | --- |
| `taxonomy` | Categories and skills shared by projects, services and matching. | FR-C04, FR-S07 |
| `projects` | Client project drafts, publishing, edits, close and cancel; public browsing. | FR-C04, FR-V01, FR-S05 |
| `proposals` | Student proposals; client shortlist and reject. | FR-S06, FR-C05 |
| `services` | Student services with packages and extras; draft, publish, pause, remove. | FR-S07, FR-C07 |
| `quotes` | Server-side price of a package plus extras. | FR-C08 |
| `orders` | One order model for both hiring paths; accept a proposal, order a service, list and read orders. | FR-C05, FR-C08, FR-C11, FR-S08 |
| `deliveries` | Requirement notes, deliveries, revision requests, completion. | FR-S10, FR-S11, FR-C10, FR-C12 |
| `reviews` | One client review per completed order; public student ratings. | FR-C14 |
| `discovery` | Freelancer directory and rule-based skills matching. | FR-V02, FR-C06, FR-S05 |
| `moderation` | Reports to Marketplace Operations; hide or restore a review. | Marketplace Operations committee |

Every module follows the same layout: `*.validation.js` → `*.service.js` (dependencies injected, so rules are tested without PostgreSQL) → `*.controller.js` / `*.routes.js` → `index.js` exporting `{ service, router }`, mounted in `src/routes.js`.

## 2. Endpoints

Roles: **public** = no session; **client** / **student** = signed-in active account of that role; **participant** = the order's client or student; **committee** = assigned Marketplace Operations member.

### Taxonomy

| Method and path | Who | Notes |
| --- | --- | --- |
| `GET /categories`, `GET /skills` | public | Seeded on Supabase (3 categories, 4 skills). |

### Projects

| Method and path | Who | Notes |
| --- | --- | --- |
| `GET /projects` | public | Open projects. Filters `q`, `category`, `skill`, `budgetMin`, `budgetMax`; sorts `newest`, `budget_asc`, `budget_desc`; `page`, `pageSize` (default 12, max 50). |
| `GET /projects/:id` | public | Any published project. Drafts are private (404 to others). |
| `GET /projects/mine` | client | Own projects in every status. |
| `POST /projects` | client | Creates a `DRAFT`. |
| `PATCH /projects/:id` | client (owner) | Only in `DRAFT` or `OPEN`; a published brief must stay complete. |
| `POST /projects/:id/publish` | client (owner) | `DRAFT` → `OPEN`. Repeating it is safe. |
| `POST /projects/:id/close`, `/cancel` | client (owner) | Close from `OPEN`; cancel from `OPEN` or `CLOSED`. Refused (409) once an order exists. |

### Proposals

| Method and path | Who | Notes |
| --- | --- | --- |
| `POST /projects/:id/proposals` | student | One per student per project; a repeat returns the existing proposal, a withdrawn one is never restored. |
| `GET /proposals/mine` | student | Own proposals. |
| `PATCH /proposals/:id`, `POST /proposals/:id/withdraw` | student (owner) | Only while `SUBMITTED` or `SHORTLISTED`. |
| `GET /projects/:id/proposals` | client (owner) | Sorts `newest`, `price_asc`, `delivery_asc`. Students appear by display name only (“Mina Z.”). |
| `POST /proposals/:id/shortlist`, `/unshortlist`, `/reject` | client (owner) | Status-guarded; a repeated decision is idempotent. |

### Services and quotes

| Method and path | Who | Notes |
| --- | --- | --- |
| `GET /services` | public | Published services. Sorts `newest`, `price_asc`, `price_desc`, `delivery_asc`. |
| `GET /services/:id` | public | Published services with packages and extras; owners also see their drafts and paused ones. |
| `GET /services/mine` | student | Own services. |
| `POST /services`, `PATCH /services/:id` | student (owner) | Up to 20 packages and 50 extras. |
| `POST /services/:id/publish`, `/pause` | student (owner) | `DRAFT`/`PAUSED` ↔ `PUBLISHED`. |
| `DELETE /services/:id` | student (owner) | Refused (409) when the service has orders. |
| `POST /services/:id/quote` | client | Body `{ packageId, extraIds }`. Returns the total calculated on the server. |

### Orders

| Method and path | Who | Notes |
| --- | --- | --- |
| `POST /proposals/:id/accept` | client (owner) | Accepts the proposal, marks the project `SELECTED` and creates the order in one transaction. Parallel accepts create exactly one order. |
| `POST /services/:id/orders` | client | Body `{ packageId, extraIds }`, header `Idempotency-Key`. The same key returns the same order; the same key with another selection is `409 IDEMPOTENCY_CONFLICT`. |
| `GET /orders` | participant | Own orders; filter by `status` and `source`. |
| `GET /orders/:id` | participant | Everyone else gets 404. |

Order responses from `GET /orders` and `GET /orders/:id` also carry `title` (the service or project title), `clientName` and `studentName` (full names; participants already see these on the payments pages). Other order responses (create, accept, deliveries) leave these three fields `null`.

The order stores a copy of the agreed terms (price, delivery days, brief or package), so later edits to the project or service do not change it. New orders start in `AWAITING_PAYMENT`; the payments module moves them to `IN_PROGRESS`.

### Deliveries

| Method and path | Who | Notes |
| --- | --- | --- |
| `POST /orders/:id/requirements`, `GET …/requirements` | client adds, participants read | Up to 20 notes, before completion. |
| `POST /orders/:id/deliveries` | student | Allowed in `IN_PROGRESS` or `REVISION_REQUESTED` → `DELIVERED`. Deliveries are numbered. |
| `GET /orders/:id/deliveries` | participant | History, each delivery with its revision request if any. |
| `POST /orders/:id/revision-requests` | client | `DELIVERED` → `REVISION_REQUESTED`. |
| `POST /orders/:id/complete` | client | `DELIVERED` → `COMPLETED`. Repeating it is safe. Completion does **not** release money. |

### Reviews

| Method and path | Who | Notes |
| --- | --- | --- |
| `POST /orders/:id/review` | client (order owner) | Only for a `COMPLETED` order, once (unique per order). Body `{ rating: 1–5, comment? (≤ 2000) }`. |
| `GET /orders/:id/review` | participant | The order's review. |
| `GET /students/:id/reviews` | public | Published reviews and the rating summary. Hidden reviews are neither shown nor counted. Reviewers appear as first name and last initial. |

### Discovery and matching

| Method and path | Who | Notes |
| --- | --- | --- |
| `GET /freelancers` | public | Students with published services. Price range, sorts `name`, `name_desc`, `price_low`, `services`. Each provider carries `hasPublicProfile`. |
| `GET /matching/projects`, `/matching/services`, `/matching/freelancers` | public | Query `skills` (comma list, ≤ 10) and/or `category`, `limit` (≤ 50). |

Matching is **rule-based, not AI**. The visitor chooses the skills; nothing is inferred from the account. Each result carries an explanation (“Matches 2 of your 3 selected skills: React, Figma.”) with the shared skill ids, and results are ranked by shared skills, then title, then id. At most 500 candidates are read per request.

### Moderation

| Method and path | Who | Notes |
| --- | --- | --- |
| `POST /reports` | client or student | Body `{ subjectType: Project \| Service \| Proposal \| Review, subjectId, reason }`. Opens one Marketplace Operations case per subject; repeats return 200. Only items the reporter can see may be reported. |
| `POST /committee/marketplace/cases/:id/review-visibility` | committee (assigned) | Body `{ action: HIDE \| RESTORE, reason }`. Only for review cases. Recorded in the case history and the audit log. |

Assigning, listing and resolving cases use the shared committee-cases module (Member 3).

## 3. Statuses

| Record | Statuses |
| --- | --- |
| Project | `DRAFT` → `OPEN` → `SELECTED`; `OPEN` → `CLOSED`; `OPEN` or `CLOSED` → `CANCELLED`. (`UNDER_REVIEW` exists in the schema but is not used yet.) |
| Proposal | `SUBMITTED` ↔ `SHORTLISTED` → `ACCEPTED` / `REJECTED`; `WITHDRAWN` by the student. |
| Service | `DRAFT` → `PUBLISHED` ↔ `PAUSED`. |
| Order | `AWAITING_PAYMENT` → `IN_PROGRESS` → `DELIVERED` ↔ `REVISION_REQUESTED`; `DELIVERED` → `COMPLETED`. (`CANCELLED` is reserved; cancellation rules are undecided.) |
| Review | `PUBLISHED` ↔ `HIDDEN`. |

## 4. Design rules

- **No leaks through status codes.** A missing record, a malformed id and someone else's record all return the same 404.
- **Race-safe writes.** Every status change is a guarded `updateMany` on the expected "from" status inside a transaction, plus unique constraints (one proposal per student and project, one order per project or proposal, one review per order). Parallel requests produce exactly one change; the others get the existing result or a 409.
- **Order status has one writer.** Only the orders service changes an order's status after it is created; deliveries call it in the same transaction as their rows.
- **Minimal personal data.** Other users appear only as "First L." (`src/shared/names.js`); no emails, roles or verification data are returned.
- **EGP only.** `src/shared/money.js` converts between EGP and piastres.

## 5. Tests

- Unit tests (`backend/tests/`): `taxonomy`, `projects`, `proposals`, `services`, `quotes`, `orders`, `deliveries`, `reviews`, `discovery`, `moderation`. They use in-memory fakes with transaction rollback and serialized transactions, so race rules are exercised without a database. Run with `npm test` in `backend`.
- Real-database runs on Supabase (fictional `.invalid` users, every row removed afterwards and table counts compared):
  - full project → proposal → order → payment → delivery → completion flow, and service orders: 35/35;
  - discovery and matching: 11/11;
  - reports and case handling: 13/13;
  - reviews and hide/restore: 19/19.

## 6. Open team decisions

These are deliberately **not** implemented until the team decides:

- Whether verification is required before proposing or publishing (BR-06 vs "verification gates"). Today any active student may.
- Whether accepting one proposal automatically rejects the others. Today they stay as they are and the project is `SELECTED`.
- Minimum and maximum prices.
- Order cancellation and refunds.
- Whether a client can edit a review.
- Moderation actions on projects, services and proposals (today only reviews can be hidden; other cases can be resolved).
