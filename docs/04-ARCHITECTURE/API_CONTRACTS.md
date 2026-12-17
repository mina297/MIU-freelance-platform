
---
title: API Contracts
type: proposed-api
status: partial-implementation
tags: [MIU, API, backend]
---

# MIU Freelance Platform — API Contracts

## Status

> [!WARNING]
> Unless explicitly marked implemented below, endpoints are proposed future API
> conventions, not finalized SRS endpoint specifications or implementation claims.

### Implemented email registration

`POST /api/v1/auth/register` is implemented for Task 2 part 4. Public health
`GET /api/v1/health`, Login, current-user and Logout below also exist.
Other endpoints remain proposed.
Registration is not yet connected to React and does not authenticate the user.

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
```

Biometric uploads require a later provider-specific privacy and security design.

### Projects and Proposals

```text
GET    /api/v1/projects
POST   /api/v1/projects
GET    /api/v1/projects/:id
PATCH  /api/v1/projects/:id
GET    /api/v1/projects/:id/proposals
POST   /api/v1/projects/:id/proposals
PATCH  /api/v1/proposals/:id
POST   /api/v1/proposals/:id/withdraw
POST   /api/v1/proposals/:id/accept
```

### Services

```text
GET    /api/v1/services
POST   /api/v1/services
GET    /api/v1/services/:id
PATCH  /api/v1/services/:id
GET    /api/v1/services/:id/packages
```

### Orders

```text
GET    /api/v1/orders
POST   /api/v1/orders
GET    /api/v1/orders/:id
GET    /api/v1/orders/:id/messages
POST   /api/v1/orders/:id/messages
POST   /api/v1/orders/:id/deliveries
POST   /api/v1/orders/:id/revisions
POST   /api/v1/orders/:id/accept-delivery
```

### Payments — Sandbox/Future Integration

```text
POST   /api/v1/payments/checkout
GET    /api/v1/payments/:id
GET    /api/v1/orders/:id/escrow
GET    /api/v1/transactions
POST   /api/v1/refunds/request
```

These routes are proposals only. Actual payment endpoints, webhook handling, and escrow architecture depend on approved providers and legal arrangements.

### Administration

```text
GET    /api/v1/admin/dashboard
GET    /api/v1/admin/committee-accounts
POST   /api/v1/admin/committee-accounts
PATCH  /api/v1/admin/committee-accounts/:id
GET    /api/v1/admin/audit-events
```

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

- [System Architecture](SYSTEM_ARCHITECTURE.md)
- [Data Models](DATA_MODELS.md)
- [Project Scope](../01-PROJECT/PROJECT_SCOPE.md)
