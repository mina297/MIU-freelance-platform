# Authentication Security Policy

Implemented 18 December 2026 after inspection and user approval. The user's latest
button instruction overrides the original blanket in-flight disabling requirement:
**Reset disables immediately during submission; other buttons remain natively
enabled in flight, ignore duplicate submissions, and disable during a 429 cooldown.**
No authentication/provider replacement, extra runtime dependency, branch or commit.

## Architecture and rate-limit configuration

Existing Express routes, Prisma/PostgreSQL accounts, scrypt password hashing,
HttpOnly cookie sessions and Resend recovery emails are preserved. The old custom
in-memory `loginLimiter.js` is replaced by a shared PostgreSQL-backed policy;
express-rate-limit/Redis are not installed or required. PostgreSQL is already the
shared database for this project and satisfies the shared persistent storage rule.

| Scope | Limit / key | Behavior |
| --- | --- | --- |
| Forgot identifier | 1 accepted request / rolling 60 seconds / normalized email | Applies equally to registered, unregistered and inactive addresses, across IPs/instances. Repeats return generic 429 with Retry-After. |
| Forgot IP | 5 accepted JSON requests / rolling 15 minutes / source IP | Independent protection; changing email cannot evade the IP budget. |
| Reset IP | 10 accepted JSON requests / rolling 15 minutes / source IP | Invalid/mismatched/expired token requests are still limited. |
| Login failures | 5 credential failures / rolling 15 minutes / normalized email **and IP pair** | First five failed credentials return generic 401. Further attempts for that pair return 429 until a slot expires. Success clears that pair's prior failures; successful logins never become failure records. |
| Login IP | 30 accepted JSON requests / rolling 15 minutes / source IP | Additional request budget, separate from credential failures. Counts successful requests for automation protection, not as credential failures. |
| Register IP | 5 accepted JSON requests / rolling 15 minutes / source IP | Includes field-validation failures and successful registrations; the next request returns 429. |
| Password change IP | 5 requests / rolling 15 minutes / source IP | Preserves protection on authenticated security changes. |

"Accepted JSON" means requests passing origin/media-type/body-parser guards;
malformed JSON, oversized/compressed bodies and hostile origins are rejected by
their existing guards. A blocked request does not extend its cooldown. Windows
are rolling event timestamps, not a fixed reset bucket.

The Login key is deliberately an account/IP pair rather than a global hard account
lock: an attacker cannot exhaust a victim's Login budget from another IP. This
does not provide permanent account lockout. A correct password is also blocked on
an already-exhausted pair until the earliest failure expires; requests are not
verified past that limit. A success before exhaustion clears the pair's failures.

### Storage, concurrency and privacy

`AuthRateLimit` stores an opaque HMAC-SHA256 key, bounded JSON events and expiry.
Keys are derived from scope and normalized identifiers using a shared secret.
Raw emails/IPs, passwords, reset tokens and session tokens are not stored in keys
or event payloads. The table enables RLS and revokes PUBLIC/anon/authenticated grants.

Parameterized SQL inserts the bucket if absent and locks it with FOR UPDATE
inside a Prisma transaction. PostgreSQL's clock supplies admission timestamps, so
instances use one clock and one state. Event pruning/updates are atomic. Expired
rows are cleaned opportunistically on auth traffic; logical expiry does not depend
on cleanup. Database/secret failure fails closed through the sanitized error handler;
there is no production in-memory fallback. Explicit memory adapters exist only in tests.

Login reserves a slot before expensive verification, preventing concurrent attempts
from exceeding five admissions for a pair. Reservations expire after 60 seconds;
failure converts the reservation to a failure timestamp, success clears prior
failures while preserving other active reservations, and operational errors cancel
the reservation. An expired admission cannot mint a session. No credential value
is part of rate-limit state.

Forgot identifier admission occurs before account lookup, so both 200 and 429
behavior depend on request history, not account existence. Only after generic 200
does existing issuance/delivery run. Its persistent User timestamp remains an
additional issuance safeguard. Admission time is passed through so the public and
issuance cooldowns agree. Missing mail configuration is a global 503 for all emails.

### Proxy configuration

Default: trust no proxy and ignore arbitrary forwarded IP headers. Optional
AUTH_TRUSTED_PROXIES accepts explicit IPv4/IPv6 addresses or nonzero CIDRs only.
Blanket trust, hop counts, hostnames and zero-prefix CIDRs are rejected. Only list
the actual reverse proxy's network. The proxy must correctly replace/append client
forwarding headers and terminate HTTPS as documented by the deployment operator.
Deployment topology is not inferred or configured by trusting all clients.

## Reset token and password behavior

Existing random 32-byte secrets are stored only as SHA-256 hashes. New records
explicitly use the same timestamp for createdAt and expiresAt minus **900,000 ms**.
Both initial lookup and conditional consumption enforce expiry server-side.

Existing transactions conditionally update the user credential version/password,
consume the token and all outstanding links, revoke sessions and audit together.
Failure rolls back the operation; simultaneous consumption has one winner. The
partial unique reset index and new-issuance invalidation remain in place. Existing
scrypt hashing, 8–128-character letter/number policy and matching confirmation are
retained. No password/hash is returned and Reset never auto-signs in.

## Frontend behavior

- AuthForm uses one feature-local submission controller. It prevents a second API
  call synchronously, regardless of native button state or Enter/click repetition.
- Reset: disabled immediately in flight, shows Resetting…, re-enables on ordinary
  failure, and disappears after success. Existing invalid/expired-token messages
  and Sign in/new-link paths remain.
- Forgot/Login/Register: native button remains enabled while the request is in
  flight per the user's override; Sending… / Signing in… / Creating account… and
  aria-busy communicate processing. Duplicate submissions are ignored.
- A 429 result disables every form's submit button for Retry-After seconds, displays
  a localized remaining-time message and re-enables automatically. Counter updates
  do not announce every tick as a live alert. Backend policy remains authoritative.
- All three API adapters preserve rate-limit metadata, including non-JSON 429
  responses. Retry-After seconds/HTTP-date formats are supported with a bounded
  fallback. No password, token or cooldown is persisted to browser storage.

## Dependencies and environment

Dependencies reused: Express, Prisma, PostgreSQL/pg and Node crypto; frontend
React/React DOM/Vite. No new packages.

Required: existing DATABASE_URL and **AUTH_RATE_LIMIT_SECRET**, at least 32 random
characters and identical on every backend instance. A random secret was configured
in this workspace's ignored backend/.env without displaying it. On a new deployment,
generate a new strong secret securely and share it only among that deployment's
backend instances; don't rotate it casually during active windows.

Optional: DIRECT_URL for Prisma migrations; AUTH_TRUSTED_PROXIES (default empty).
Existing AUTH_ALLOWED_ORIGINS, NODE_ENV=production and trusted HTTPS deployment
remain necessary for browser auth in production. Recovery still uses APP_ORIGIN,
RESEND_API_KEY, MAIL_FROM and optional EMAIL_LOGO_PATH. No secrets belong in Vite,
source control or this document. Restart the backend after code/env changes.

Migrations `20261218040000_auth_rate_limits` and `20261218050000_password_history` (last-5 password reuse prevention for reset and change) were successfully applied on Supabase;
Prisma Client regenerated. It adds the protected rate-limit table and preserves
accounts/passwords. Website data remains remote; test accounts used only a
disposable, guarded local PostgreSQL database that was stopped afterward.

## Files changed

- Backend app wiring; authLimits.js, rateLimitStore.js, trustedProxy.js;
  Login/Register/security routes; accountSecurity.js; Prisma schema/new migration;
  backend/.env.example. Old loginLimiter.js removed, not duplicated.
- Frontend AuthForm, authSubmission.js, rateLimitFeedback.js; Login/Register/Forgot/
  Reset pages and API adapters; Arabic loading/countdown strings.
- Backend test adapters and affected HTTP tests; auth-policy unit/integration
  tests; database runner. Frontend authPolicy tests. Documentation updated.

## Verified results

- Backend full suite: **88 passed, 0 failed**.
- Real PostgreSQL/HTTP integration: **20 passed, 0 failed**. Two independent app
  instances share counters; ten concurrent Register requests admit only five.
  Known/unknown Forgot replies/cross-IP cooldowns, independent IP limits, rolling
  Login failures/success reset/another-IP access, exact expiry and prior reset
  race/rollback/Login journeys passed. Test-only aging of stored events verifies
  expiry without waiting 15 minutes or changing production clocks.
- Focused frontend/API/submission/language suite: **36 passed, 0 failed**.
- Frontend route/provider/registration regression group: **18 passed, 0 failed**
  (overlaps the policy group above; these counts are not unique-test totals).
  Frontend build and lint passed. The pre-existing chunk warning remains.
- Tests use controlled clocks/deferred promises plus actual AuthForm SSR markup
  to verify pending/disabled/loading/countdown states. They do not claim a live
  browser click-through or real inbox delivery. No full frontend suite rerun is
  claimed; the earlier unrelated footer test remains outside scope.
- Final Task 2 follow-up: 17/17 frontend controller/provider/recovery/policy tests
  passed, including discarding a pre-change session read after a successful
  security mutation. Fresh server checks still preserve an unrelated valid session.
  Lint/build passed. A real authorized reset email was accepted by Resend (HTTP
  200); inbox arrival and live reset completion have not been confirmed.

## Final requirement matrix

| Requirement | Status | Evidence / scope |
| --- | --- | --- |
| One Forgot request per account/60s across IPs | PASS | Shared normalized identifier admission plus persistent issuance guard. |
| 429, Retry-After, frontend remaining wait | PASS | HTTP/integration and frontend metadata/controller/markup checks. |
| Independent Forgot IP protection | PASS | Different identifiers still exhaust the same IP budget. |
| Registered/unregistered privacy | PASS | Both receive identical generic acceptance and rate-limit behavior. |
| One-time, invalid and expired reset rejection | PASS | Existing/new real DB/HTTP cases. |
| Exactly 15-minute new token lifetime | PASS | Real DB difference expiresAt-createdAt equals 900000 ms. |
| Atomic password/consumption and race protection | PASS | Real simultaneous attempts have one winner; rollback checks pass. |
| Hashing, policy validation, other-link invalidation | PASS | Existing scrypt and reset security regressions pass. |
| Five rolling failed Login attempts | PASS | Email/IP pair; not an attacker-triggerable global account lock. |
| Success is not a failure / counters clear/expire | PASS | Six successful logins permitted, rolling slots expire individually. |
| Additional Login IP protection | PASS | Shared 30-request budget independent of pair failures. |
| No permanent/easy cross-IP account lockout | PASS | Exhausted attacker pair does not block another source IP. |
| Generic Login failure messages | PASS | Existing missing/wrong/inactive regression preserved. |
| Five Register requests/IP/15m and expiry | PASS | Parallel, cross-instance and expiry checks. |
| Reset immediate disable/loading/no duplicates | PASS | Submission controller and actual markup; success removes form. |
| Other buttons only natively disable on cooldown | PASS | Explicit latest user override; in-flight duplicates still blocked. |
| Shared multi-instance storage / no unnecessary packages | PASS | PostgreSQL store, row transactions and two-app tests; no Redis required. |
| No secrets in keys/logs | PASS | HMAC identifiers and existing fixed operational event logging. |
| Explicit trusted proxy support / spoof rejection | PASS | Config validator and forwarded-header tests. |
| Actual production proxy topology acceptance | NOT IMPLEMENTED | No deployed proxy topology was supplied or exercised. |
| Live browser/mobile/assistive-technology acceptance | NOT IMPLEMENTED | Automated controller/render checks only. |
| Real recovery provider acceptance | PASS | Authorized remote account reset issued; existing Resend transport returned HTTP 200. |
| Real recovery inbox arrival and live link use | NOT IMPLEMENTED verification | Recipient confirmation still pending; provider acceptance alone is insufficient. |

No remaining implementation FAIL is known in the tested scope. PASS is not a
production security certification.

## Remaining limitations

Remote recovery incident follow-up (18 December): reproduced `P2028` in a real
Supabase rate-limit transaction. The shared Prisma client now sets bounded
`maxWait: 5000` and `timeout: 15000`; previously it inherited the shorter defaults.
See [Prisma 7 transaction options](https://www.prisma.io/docs/orm/v7/reference/prisma-client-reference#transactionoptions).
The locked row and post-lock database clock are read in one materialized CTE,
reducing a remote round trip. Limits, locking, rollback and token rules remain.
All 88 backend tests and the existing 20 PostgreSQL integration tests passed after
the fix. Four live Supabase store checks passed, and after backend restart the
Vite proxy returned 200 then 429 with Retry-After for a fictional unknown address.
An additional targeted regression holds a real transaction beyond five seconds
and verifies a later failure still rolls back its writes. No real password was
changed. New recovery requests invalidate earlier emails by design.

Shared NATs still share IP budgets; particularly Register's five-request policy
can constrain busy networks. Distributed attackers can vary IPs; upstream abuse
controls may still be needed. Browser countdown resets on remount/reload, but the
backend immediately enforces its remaining wait. Counter-store/database outages
fail closed and reduce auth availability. All instances must share the HMAC secret.
Durable recovery mail dispatch/inbox acceptance, deployed proxy verification and
live browser acceptance remain separate work; no production guarantees are claimed.
