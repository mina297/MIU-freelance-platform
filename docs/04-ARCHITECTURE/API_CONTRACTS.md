
---
title: API Contracts
type: proposed-api
status: partial-implementation
tags: [MIU, API, backend]
---

# MIU Freelance Platform — API Contracts

19 December: [Stripe test checkout](../06-MODULES/STRIPE_CHECKOUT.md) documents
`GET /api/v1/payments/stripe-config`, authenticated client-only
`POST /api/v1/orders/stripe-intent` and `/orders/stripe-confirm`, and the signed
raw-body `POST /api/webhooks/stripe` (also `/api/v1/webhooks/stripe`). Existing
simulated checkout/provider-event entry points now return 410 in the app.

### Current Member 1 provider/policy additions

`GET /api/v1/assistant/config` is public and returns available/provider (no
secrets). `POST /api/v1/assistant/chat` accepts only message (1–500 chars),
history (up to eight user/assistant text entries), locale en/ar and
consentAccepted:true. It provides public guidance only. Origin and shared
IP/account/global budgets apply; no key/model yields safe 503.
`POST /api/v1/orders/:id/messages/:messageId/translation` accepts only
targetLanguage en/ar and consentAccepted:true; it authenticates an active
participant and loads the original server-side. Success is `{data:{text,
provider:"groq",automated:true,...}}`; no original is replaced or response ID
exposed. Verification submissions accept optional clientAffiliation MIU/EXTERNAL
matching MIU_ID/GOVERNMENT_ID. Third-attempt resubmission decisions return the
effective ESCALATED status. Notification preference capability flags reflect
configured email/reminder availability. See
[handover](../07-HANDOVER/MEMBER1_PROVIDERS_AND_POLICY.md).

## Status

Current auth restriction contract (18 December) is in
[Authentication Security Policy](../../AUTHENTICATION_SECURITY_POLICY.md), which
supersedes historical rate-limit defaults below. Rate-limited requests return
`429`, `Cache-Control: no-store`, integer `Retry-After` seconds and
`{ok:false,code:"RATE_LIMITED",retryAfterSeconds,errors:{form:...}}`.
Forgot repeats within 60 seconds now return this same generic restriction for
both registered and unregistered normalized addresses, across IPs. Register permits
five accepted JSON requests/IP/rolling 15 minutes. Login permits five rolling
credential failures per email/IP pair and 30 requests/IP/15 minutes independently.
No account existence, limiter key or password/reset secret is returned.

> [!WARNING]
> Unless explicitly marked implemented below, endpoints are proposed future API
> conventions, not finalized SRS endpoint specifications or implementation claims.

### Implemented email registration

Task 2 completion update (18 December): email registration is connected to React.
The frontend composes Register and Login, confirms the cookie and opens `/profile`.
Register HTTP itself remains creation-only. Recovery, security, profile and file
endpoints below supersede the earlier proposed/absent integration notes.

### Implemented recovery, account security, profiles and private-file interface

All paths below start with `/api/v1`. Authenticated routes derive identity only
from the HttpOnly session cookie; caller IDs/roles are not accepted in mutation
bodies. Mutations use the existing JSON/origin/transport guards. Errors are safe
`{ok:false,errors:{...}}`, no-store. Passwords follow the existing 8–128 character
letter-and-number policy with matching confirmation.

| Method/path | Input | Result/access |
| --- | --- | --- |
| `POST /auth/forgot-password` | `{email}` | Generic 200 regardless of account existence. 503 if mail config is absent; 400 invalid input; 429 limited. No token/account returned. |
| `POST /auth/reset-password` | `{token,password,confirmPassword}` | 200 after single-use, unexpired token consumption; invalid/used/expired tokens return 400. Revokes all sessions/reset links; clears cookie. |
| `POST /users/me/password` | `{currentPassword,password,confirmPassword}` | Active authenticated owner only; verifies current password, invalidates all sessions/reset links and clears cookie. |
| `GET /users/me/sessions` | None | Own unrevoked/unexpired/non-idle sessions, dates/IDs only, max 100; no token/hash/IP. |
| `POST /users/me/sessions/revoke` | `{}` | Signs out all own sessions, invalidates reset links and increments credential version. |
| `GET /users/me/profile` | None | Own Student/Client profile: `{id,displayName,role,verified,data,version,isPublic}`. Default empty data/private/version 0. |
| `POST /users/me/profile` | `{version,isPublic,data}` | Replaces editable data only for own Student/Client account; stale version 409; publication requires explicit boolean. Successful writes audit atomically. |
| `GET /profiles/:id` | UUID path | Published active Student/Client only, otherwise 404. Excludes email, contact/security settings and private version/publication metadata. |
| `GET /files/:id/download` | UUID path | Active owner by default; missing/foreign/deleted 404. Proxies audited attachment bytes with no-store, nosniff and sandbox; no bucket/key/provider URL returned. |

**Public student summary (function for Member 5).** `getPublicStudentSummary(prisma, id)` in
`backend/src/features/profiles/publicSummary.js` returns
`{id, displayName, headline, shortBio, location, skills, languages, verified}` for a
published, active Student, or `null` (the HTTP layer answers 404). It never returns email,
country, account status, version, links, rate or unpublished data; new profile fields stay
private until added to its allowlist. `GET /profiles/:id` uses the same
`isPubliclyVisible` rule. Ratings come from Member 2 and are not part of this summary.

**Student portfolio (Member 1).** Students keep up to 12 items; each has a title (≤120),
an optional description (≤500) and one image stored in the private bucket.

| Endpoint | Input | Result |
| --- | --- | --- |
| `GET /users/me/portfolio` | None | Own items with `hasImage`, `mediaType`, `size`, `imageUrl`. Student only. |
| `POST /users/me/portfolio` | `{title, description?}` | 201 new item; 409 at 12 items. |
| `PATCH /users/me/portfolio/:id` | `{title?, description?}` | Own item only, otherwise 404. |
| `DELETE /users/me/portfolio/:id` | None | Removes the item and its stored image. |
| `PUT /users/me/portfolio/:id/image` | Raw bytes, `Content-Type` image/png, image/jpeg or image/webp, ≤5 MB | The format is checked from the file's bytes, not the declared type or name; 415 on mismatch, 413 when too large. Replaces and deletes the previous image. |
| `GET /profiles/:id/portfolio` | UUID path | Items that have images, only for a published, active student, otherwise 404. No storage keys. |
| `GET /portfolio/:itemId/image` | UUID path | Image bytes for the owner, or for anyone while the owner's profile is published; otherwise 404. `nosniff`, sandbox CSP, `private` cache of 60 seconds. |

All writes require the student's own session and an allowed origin, and are audited as
`PORTFOLIO_CHANGED`. Upload needs `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` and
`PRIVATE_STORAGE_BUCKET`; without them uploads answer 503. Migration
`20261218190000_portfolio_items` adds the table with RLS and no browser grants.

Editable profile data: headline ≤120, shortBio ≤500, about ≤5000, location ≤120,
organizationName/fieldOfStudy ≤150, yearLabel ≤80, availability ≤100; skills and
languages up to 30 non-empty strings ≤80; links up to five credential-free HTTPS
URLs ≤500; rateEGP null or 0–1,000,000 with at most two decimals. IDs, names, emails,
account/verification states and credentials cannot be changed through this API.
No anonymous browser grants on the database tables are introduced.

Recovery email tokens use a URL fragment on the trusted configured APP_ORIGIN;
issuance has a persistent 60-second cooldown per account, shared across processes
and IPs, in addition to 5 Forgot requests/IP/15 minutes. Cooldown responses remain
generic 200 and issue no new link. Every newly issued link invalidates older ones.
The frontend removes the token fragment on load and never puts it into browser storage. Mail dispatch
is in-process after the generic response; production durability/monitoring remain
pending. See [email setup](../05-DEVELOPMENT/RECOVERY_EMAIL_SETUP.md) and
[Task 2 boundaries](../07-HANDOVER/MEMBER1_BACKEND_TASK2.md).

### Email registration request and response

`POST /api/v1/auth/register` is implemented for Task 2 part 4. Public health
`GET /api/v1/health`, Login, current-user and Logout below also exist.
Endpoints not explicitly implemented remain proposed.
Registration is connected to React; creation alone does not authenticate the user.

Content-Type: `application/json`; uncompressed UTF-8 body, maximum 16 KiB.
Example fictional client input:

```json
{
  "firstName": "Demo",
  "lastName": "Client",
  "email": "demo.client@example.test",
  "password": "FictionalExample123!",
  "confirmPassword": "FictionalExample123!",
  "role": "client",
  "country": "Egypt",
  "acceptTerms": true,
  "emailSubscription": false
}
```

`student` is the other permitted role; its email must end with
`@miuegypt.edu.eg`. This format rule does not verify ownership or MIU affiliation.
Unknown fields, privileged roles/statuses and server-generated timestamps are
rejected. Full limits are in the [authentication module](../06-MODULES/AUTHENTICATION.md).

| HTTP status | JSON result |
| --- | --- |
| 201 | `{ "ok": true, "user": { ... } }` |
| 400 | `{ "ok": false, "errors": { "fieldName": "message" } }` for field validation or a `form` error for malformed JSON |
| 409 | `{ "ok": false, "code": "EMAIL_IN_USE", "errors": { "email": "This email address is already in use." } }` |
| 403 | `{ "ok": false, "errors": { "form": "This request origin is not allowed." } }` |
| 413 | `{ "ok": false, "errors": { "form": "The request body is too large." } }` |
| 415 | `{ "ok": false, "errors": { "form": "message" } }` for unsupported content type, charset or compression |
| 500 | `{ "ok": false, "errors": { "form": "Unable to complete the request. Try again later." } }` |

`user` contains only id, firstName, lastName, displayName, email, role,
accountStatus, verificationStatus, country and emailSubscription. Database enums
are returned: STUDENT/CLIENT, ACTIVE and PENDING. Lowercase frontend mapping is
pending the frontend adapter. No password, passwordHash, token or cookie is
returned. Response caching is disabled. No email is sent and verification stays
pending. Operational errors never return raw database details or stack traces.
Rate limiting and the remaining authentication controls are not implemented by
this incremental registration endpoint.

### Implemented email login and cookie issuance

`POST /api/v1/auth/login` accepts only `{ "email": "demo.client@example.test",
"password": "FictionalExample123!" }` as uncompressed JSON, up to 16 KiB.
Already provisioned Admin accounts can also sign in; no role is accepted in input.

| Status | Behavior |
| --- | --- |
| 200 | `{ "ok": true, "user": { ... } }`, using the same safe own-account fields as Register, plus a Set-Cookie header |
| 400 | Field errors or sanitized JSON parse error |
| 401 | `{ "ok": false, "code": "INVALID_CREDENTIALS", "errors": { "form": "Email or password is incorrect, or the account is unavailable." } }` |
| 403 | Unapproved Origin, cross-site Fetch Metadata, or non-HTTPS request in secure-cookie mode |
| 413/415 | Oversized body or unsupported media/encoding/charset |
| 429 | Generic form error and Retry-After; no credential/session check |
| 500 | Generic operational error, with no database details or stack |

The cookie is HttpOnly, SameSite=Lax, Path=/, host-only and expires with the session
(8-hour absolute limit, 30-minute idle enforcement). Local HTTP uses `miu_session`;
production uses Secure `__Host-miu_session` and requires HTTPS. No raw token or
token hash appears in JSON. Issuance generates a fresh token and atomically revokes
the previous supplied valid-format cookie session. Credential failures revoke the
supplied prior session and clear the browser cookie; input/operational handler
failures clear the cookie without claiming global logout. Parser/origin/rate
failures execute no session operation. No email or verification change occurs.

Both auth POSTs validate exact Origin against AUTH_ALLOWED_ORIGINS (development
defaults: localhost/127.0.0.1 ports 5173/3099), reject cross-site Fetch Metadata,
require JSON and disable response caching. Non-browser requests lacking those
browser headers are supported. Production requires explicit origins and trusted
TLS deployment; forwarded headers are not trusted by default. Login's initial
single-process limit is 10 accepted JSON attempts per IP per 15 minutes, resetting
on restart. Current-user checks and Logout are implemented below. A deployment-wide
limiter, authentication on other APIs, credentialed CORS and React integration remain pending.

### Implemented current user and logout

`GET /api/v1/users/me` accepts identity only from the configured session cookie.
It returns 200 `{ "ok": true, "user": { ... } }` with the safe own-account fields
and database enums documented above. A missing/malformed/unknown/expired/idle/revoked
session or inactive account returns 401:

```json
{ "ok": false, "code": "UNAUTHENTICATED", "errors": { "form": "Sign in to continue." } }
```

Query IDs, query tokens and Authorization bearer headers cannot select an account
or authenticate this route. Successful resolution refreshes lastSeenAt without
extending absolute expiry. Invalid cookies are cleared; there is no token in JSON
and no fresh cookie/expiry extension on successful checks.

`POST /api/v1/auth/logout` accepts `{}` or no body with application/json. It uses
only the cookie token, revokes that session and clears the matching cookie. Missing,
unknown, expired or already-revoked sessions all return 200 `{ "ok": true }`.
Other sessions are unaffected. Nonempty bodies, null and arrays return 400; GET
Logout is not implemented. It does not accept user IDs or session tokens in JSON.

Both routes enforce Origin/Fetch Metadata and secure-mode HTTPS controls, return
no-store and sanitized 500s for operational errors. Me errors and Logout storage
errors clear the browser cookie; a 500 does not claim successful database revocation.
Logout also uses the shared 16 KiB JSON/parser/type limits. No browser/CORS/React
integration is claimed by these backend endpoints.

## 1. Purpose

Provide a starting point for aligning future backend APIs with frontend modules.

API decisions will be finalized during backend development.

## 2. Proposed API Conventions

Possible base path:

`/api/v1`

Suggested practices:
- JSON requests and responses
- HTTPS in deployed environments
- Server-side validation
- Authenticated protected endpoints
- Consistent error responses
- Pagination for large collections
- Idempotency for critical operations
- Role and ownership checks

## 3. Proposed Resource Groups

### Accounts and Authentication

```text
POST   /api/v1/auth/register
POST   /api/v1/auth/login
POST   /api/v1/auth/logout
POST   /api/v1/auth/forgot-password
POST   /api/v1/auth/reset-password
GET    /api/v1/users/me
PATCH  /api/v1/users/me
```

### Verification

```text
POST   /api/v1/verification/cases
GET    /api/v1/verification/me
GET    /api/v1/committee/verification/cases
GET    /api/v1/committee/verification/cases/:id
POST   /api/v1/committee/verification/cases/:id/decision
GET    /api/v1/admin/verification/cases/:id
POST   /api/v1/admin/verification/cases/:id/decision
```

Implemented in the backend (simulated evidence only; see
[Member 1 verification](../07-HANDOVER/MEMBER1_BACKEND_VERIFICATION.md)). Responses use
`{ data, simulated: true }`.

- `POST /verification/cases` (Student, Client): `{documentType, consentAccepted: true, capture: {faceAndDocumentInFrame}}`. A student must send `MIU_STUDENT_ID`, a client `GOVERNMENT_ID`; unknown fields are rejected. `201` creates attempt N; `200` with `created: false` returns the case already active; `409 ALREADY_VERIFIED` or `RESUBMISSION_NOT_REQUESTED`; `422 DOCUMENT_TYPE_NOT_ALLOWED` or `CAPTURE_INCOMPLETE`.
- `GET /verification/me`: `{status, accountVerificationStatus, requiredDocumentType, canSubmit, decisionReason, attempts[], affiliation}`. Status is `NOT_SUBMITTED` before the first attempt.
- `GET /committee/verification/cases[?status&page&pageSize]`: the caller's assigned cases only. `GET …/:id`: applicant name and role, document type, attempt history, simulated evidence; each view is audited.
- `POST …/:id/decision`: `{outcome: APPROVED | REJECTED | RESUBMISSION_REQUESTED | ESCALATED, reason}`. The reason of a rejection or resubmission request is shown to the applicant.
- `POST /admin/verification/cases/:id/decision` (Super Admin, escalated cases only): the same outcomes except `ESCALATED`. `POST /admin/cases/:id/decision` refuses verification cases.
- Other committees' reviewers, unassigned reviewers and applicants receive `403` or `404`; suspended accounts `403`.
- `GET /verification/me` and the reviewer detail include `documentPath: {requiredDocumentType, provisional, note}`. For clients `provisional` is `true`: a temporary path until the MIU-connected/external method is approved (OD-18).
- Where the migration is not applied every verification route answers `503 FEATURE_UNAVAILABLE`; a provider that is not configured answers `503 PROVIDER_UNAVAILABLE`.
- Provider seam: [Member 1 verification](../07-HANDOVER/MEMBER1_BACKEND_VERIFICATION.md#provider-interface-mock-now-external-later).

Biometric uploads require a later provider-specific privacy and security design.

### Projects, Proposals, Services, Orders, Reviews, Discovery — Implemented (M2)

Implemented on 18 December 2026. Roles, bodies, statuses and rules are in
[Member 2 — Marketplace API](M2_MARKETPLACE_API.md); this list replaces the earlier proposal.

```text
GET    /api/v1/categories | /skills
GET    /api/v1/projects | /projects/mine | /projects/:id
POST   /api/v1/projects | /projects/:id/publish | /close | /cancel
PATCH  /api/v1/projects/:id
GET    /api/v1/projects/:id/proposals          POST /api/v1/projects/:id/proposals
GET    /api/v1/proposals/mine                  PATCH /api/v1/proposals/:id
POST   /api/v1/proposals/:id/withdraw | /shortlist | /unshortlist | /reject | /accept
GET    /api/v1/services | /services/mine | /services/:id
POST   /api/v1/services | /services/:id/publish | /pause | /quote | /orders
PATCH  /api/v1/services/:id                    DELETE /api/v1/services/:id
GET    /api/v1/orders | /orders/:id
POST   /api/v1/orders/:id/requirements | /deliveries | /revision-requests | /complete | /review
GET    /api/v1/orders/:id/requirements | /deliveries | /review
GET    /api/v1/students/:id/reviews | /students/:id/summary   (summary: M5, see M5_PUBLIC_STUDENT_SUMMARY.md)
GET    /api/v1/freelancers | /matching/projects | /matching/services | /matching/freelancers
POST   /api/v1/reports
POST   /api/v1/committee/marketplace/cases/:id/review-visibility
```

Order messages are not implemented; requirement notes cover client instructions for now.

### Payments — Sandbox/Future Integration

```text
POST   /api/v1/payments/checkout
GET    /api/v1/payments/:id
GET    /api/v1/orders/:id/escrow
GET    /api/v1/transactions
GET    /api/v1/earnings
POST   /api/v1/payments/provider-events
POST   /api/v1/refunds/request
```

`GET /earnings` (student) and `POST /payments/provider-events` (signed sandbox events) are
implemented as sandbox endpoints. Checkout requires an `Idempotency-Key` header. Refunds
remain unimplemented.

These routes are proposals only. Actual payment endpoints, webhook handling, and escrow architecture depend on approved providers and legal arrangements.

### Administration

```text
GET    /api/v1/admin/dashboard
GET    /api/v1/admin/users
PATCH  /api/v1/admin/users/:id/status
GET    /api/v1/admin/committee-accounts
POST   /api/v1/admin/committee-accounts
PATCH  /api/v1/admin/committee-accounts/:id
GET    /api/v1/admin/audit-events
```

`GET /admin/users` (Super Admin only, read-only) lists every account: `id`, `name`, `email`,
`role`, `accountStatus`, `verificationStatus`, `createdAt`. Query: `search` (name or email, up to
100 characters), `role`, `status`, `page`, `pageSize` (1 to 100, default 20). Credentials, sessions
and identity documents are never returned. 
`PATCH /admin/users/:id/status` takes `{ status, reason }` where status is `ACTIVE`, `SUSPENDED` or
`BANNED` and the reason (up to 500 characters) is required. Suspension takes effect on the next
request. Rules: a Super Admin account and the caller's own account cannot be changed (409); a
`BANNED` account is final and a `DEACTIVATED` one is the user's own choice, so neither can be changed
(409); repeating the current status changes nothing. The change and its audit event (`user.suspended`,
`user.reactivated`, `user.banned`) commit together. Verification status is not changed here: it
belongs to the Verification Committee workflow, which is not built yet.

### Committee Cases — Implemented (sandbox)

```text
GET    /api/v1/admin/cases
POST   /api/v1/admin/cases
GET    /api/v1/admin/cases/:id
POST   /api/v1/admin/cases/:id/assign
POST   /api/v1/admin/cases/:id/decision
GET    /api/v1/committee/finance/cases
GET    /api/v1/committee/finance/cases/:id
POST   /api/v1/committee/finance/cases/:id/resolve
POST   /api/v1/committee/finance/cases/:id/escalate
```

Reviewers see only cases assigned to them. Support and AI/Quality will reuse the same
workflow under `/committee/support/cases` and `/committee/ai-quality/cases`.

### Support and Quality

```text
GET    /api/v1/support/tickets
POST   /api/v1/support/tickets
GET    /api/v1/support/tickets/:id
POST   /api/v1/disputes
GET    /api/v1/committee/ai-quality/reports
```

## 4. Suggested Success Response

```json
{
  "data": {
    "id": "project_001",
    "title": "Landing Page Design",
    "budgetEGP": "2500.00",
    "status": "open"
  }
}
```

This is an illustrative response, not an approved production schema.

## 5. Suggested Error Response

Implemented statuses for unusable input and outages: `400 INVALID_REQUEST` (null character
or malformed URL), `415 UNSUPPORTED_MEDIA_TYPE` (charset or encoding), `422 QUOTE_TOO_LARGE`
(delivery total too large) and `502 PROVIDER_UNAVAILABLE` (payment provider failure).

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Please review the submitted information.",
    "details": []
  }
}
```

## 6. Authentication and Authorization

The future backend must:
- Verify authenticated requests.
- Enforce role permissions.
- Enforce ownership restrictions.
- Prevent committee self-registration.
- Limit access to sensitive records.
- Record appropriate audit events.

## 7. Financial Safety

The future finance API must address:
- Provider webhook verification
- Duplicate-request prevention
- Idempotency keys
- Transaction state validation
- Audit trails
- Refund authorization
- Financial reconciliation
- Safe retry behavior

Do not implement live money movement without approved requirements and infrastructure.

## 8. Open API Decisions

- Authentication/session strategy
- Final endpoint naming
- Pagination format
- Error catalogue
- API versioning policy
- File-upload strategy
- Provider webhook contracts
- Rate limiting
- Financial status transitions
- Notification transport

## 9. Phase 1 Rule

Frontend mock data does not imply these APIs are running.

Do not generate backend services from this document unless explicitly assigned and authorized.

## Related Documents

### Phase 2 Task 6 implemented communication APIs

Participant messages/private attachments/read cursors and owner-only
notifications/unread/preferences are implemented under `/api/v1`. See the
[Task 6 contract](../07-HANDOVER/MEMBER1_BACKEND_TASK6.md#api-contract)
for methods, raw-upload headers, idempotency, pagination and errors. These do
not grant committee/admin conversation access or amend frozen order terms.
Email/reminders and external AI/translation remain unavailable.

### Phase 2 Task 5 profile additions — 18 December 2026

`DELETE /api/v1/users/me/portfolio/:id/image` is student-owner-only and
idempotent for an existing owned item. It returns `{ ok: true }`, retains
metadata, retires the private file and audits actual removal atomically.
Missing/foreign items return missing; wrong roles remain denied.

Public profile JSON includes `searchIndexable`, `allowClientMessages`, and
`presence`. Hidden presence keys are omitted; `lastActiveAt` requires explicit
consent, while `online` uses a five-minute active-session window. Public profile
GET supplies `X-Robots-Tag` from publication/indexing policy; owner GET is
noindex. Private settings never enter public data or M5's allowlisted summary.

The implemented owner profile POST accepts optional validated first/last names
and private language/appearance preferences and returns the committed profile
version. Student/client account photos use owner-only raw `PUT` and `DELETE`
`/api/v1/users/me/profile/image`; `GET /api/v1/profiles/:id/image` checks ownership
or active-account publication on every read. See the
[Task 5 contract](../07-HANDOVER/MEMBER1_BACKEND_TASK5.md#api-and-persistence).

- [System Architecture](SYSTEM_ARCHITECTURE.md)
- [Data Models](DATA_MODELS.md)
- [Project Scope](../01-PROJECT/PROJECT_SCOPE.md)
