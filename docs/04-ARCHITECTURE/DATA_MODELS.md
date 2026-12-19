
---
title: Data Models
type: conceptual-data-model
status: proposed
tags: [MIU, data-models, database]
---

# MIU Freelance Platform — Data Models

19 December Stripe sandbox: Payment adds nullable `stripeTransactionId`, `paidAt`
and `paymentDetails` (cardBrand/cardLast4 only). Existing unique `providerRef`
stores the PaymentIntent ID; `provider` is STRIPE_TEST. Order terms/amounts and
instalment/escrow states remain authoritative. Migration is prepared, not deployed.
See [Stripe checkout](../06-MODULES/STRIPE_CHECKOUT.md) for exact mappings.

Current M1 additions: VerificationDocumentType.MIU_ID; per-case
evidenceDeleteAfter/evidenceDeletedAt; client self-declaration in simulated
evidence JSON; and private NotificationEmail outbox (unique user/event key,
status/attempts, next attempt/claim lease, frozen payload and provider acceptance
metadata). Email payload excludes message/evidence content. Groq translations
and chat text are not persisted by the application. See
[policy/provider handover](../07-HANDOVER/MEMBER1_PROVIDERS_AND_POLICY.md).

Settings restoration follow-up: `Profile.data.settings` privately stores the
original account fields (`username`, `phone`, `country`, `city`, optional
`dateOfBirth`), original workspace preferences and boolean visibility choices.
Each section/key/type is validated; account email/role/status cannot be written
through these fields. Public serializers omit `settings`, and apply public
rate/availability/contact-link visibility. This uses the existing JSON column;
no migration is required. Original frontend cards and fields are retained.

Phase 2 Task 5 addition (18 December): `Profile.data.preferences` stores validated
`language` (`en`, `ar`) and `appearance` (`light`, `dark`, `system`) for the owner;
public profile serializers omit it. `PrivateFile.purpose = PROFILE_PHOTO` identifies
account images stored in the private bucket. Replacement/removal marks prior
photo records deleted under the owner row lock. No schema migration is needed.
See [Task 5](../07-HANDOVER/MEMBER1_BACKEND_TASK5.md).

Authentication policy addition (18 December): AuthRateLimit stores `key` (HMAC
digest primary key), bounded JSON `events` (request/failure/pending timestamps and
random non-credential IDs), and indexed `expiresAt`. No user FK is intentional:
unknown addresses must have indistinguishable cooldowns. No raw email, IP,
password, session or reset token is stored in the bucket. PostgreSQL transactions
and row locks serialize updates; expiry uses the database clock and opportunistic
cleanup. RLS/browser grants are restricted by migration
`20261218040000_auth_rate_limits`. See
[the policy](../../AUTHENTICATION_SECURITY_POLICY.md).

### Remote account security and profile records — 18 December 2026

Recovery-audit addition: User.lastResetRequestedAt is a nullable private timestamp
used for an atomic 60-second issuance cooldown. The SQL partial unique index
`PasswordReset_one_unused_per_user` enforces one record with usedAt null per user;
issuance consumes prior unused records in the same transaction. The partial index
is maintained explicitly by migration `20261218030000_reset_request_protection`.
It is not an ordinary Prisma @@unique across all historical reset records.

This supersedes active account/profile browser persistence below. User and Session
add integer credentialVersion (default 0). Password changes, resets and all-session
sign-out increment the user version; session resolution compares both versions.
Private versions are never returned as account summary fields.

- PasswordReset: UUID, userId, unique SHA-256 tokenHash, credentialVersion, expiresAt,
  usedAt, createdAt. Raw 32-byte random secrets are email-only; reset lifetime 15 min.
- AuditEvent: UUID, nullable actorId, controlled action/reason/outcome, targetId and
  createdAt. The internal writer appends server-derived metadata only, with no
  arbitrary request payload, passwords, reset links or document contents.
- Profile: userId primary key, allowlisted data JSON, optimistic version, isPublic
  default false, updatedAt. Public lookups require active Student/Client and explicit
  publication. Account names/role/verified badge derive from User, never editable JSON.
- PrivateFile: UUID, ownerId, unique backend-only objectKey, purpose, filename,
  mediaType, size, deletedAt and createdAt. No public bucket URLs in responses.
  Metadata creation/upload and module-specific sharing belong to consuming modules.

New tables enable RLS and revoke PUBLIC/anon/authenticated grants. Applied Supabase
migrations are recorded in the [Task 2 handover](../07-HANDOVER/MEMBER1_BACKEND_TASK2.md).
Legacy browser account/profile keys are removed on frontend mount; old local
accounts and fictional credentials are not migrated into Supabase.

### Freelancer settings records — 3 December 2026

`miu.freelancer-settings.v1` contains student-ID-keyed records with `version: 1`
and independent `account`, `notifications`, `privacy`, `payments`, `preferences`,
`security` and `management` sections. Writes allowlist/validate each section,
require an active student owner and merge current storage before saving.
`account` stores private contact requests and personal preferences; none are
copied to the public-profile model. `payments` holds only predefined fictional
method IDs plus preferred ID and notification flag. No financial credentials.
`management.request` is a simulated delete/deactivate request, not account status.
Preferences hold supported language/appearance, time zone/date format and email
communication. Security stores only UI preferences, never passwords or sessions.

Existing profile-edit records add optional `experience`, `fieldOfStudy` and
`yearLabel` public strings. Existing portfolio/account credential schemas remain
unchanged. Own-password changes replace the existing salted local verifier and
record a credential-free audit event. See
[Freelancer Settings](../06-MODULES/FREELANCER_SETTINGS.md).

### Browser demo account records — 26 November 2026

`miu.demo-accounts.v1` stores `{version: 1, users, credentials, settings, audit}`.
Users retain stable IDs, display names, role, account/verification status, email
and submitted public-registration fields. Credentials are keyed by user ID and
contain byte-array salt/hash fields (PBKDF2/SHA-256); plaintext passwords are
excluded. Settings contain registration countries and their audit events. Account
audit entries hold ID, timestamp, actor, action, target, reason, before/after and
result. Sessions remain React state, outside this record. Public profile shells
derive only from account ID, role and display name, with empty profile defaults.
Existing profile-edit/portfolio keys retain their shapes but use localStorage;
available sessionStorage entries are migrated once. No marketplace order/project
or financial persistence change. This is an editable browser demo model, not a
database/security contract. See [Authentication](../06-MODULES/AUTHENTICATION.md).

### Simulated order delivery records (24 October 2026)

Optional immutable `Order.deliveries` stores submission ID, handover text, fictional
sample IDs, submittedBy/submittedName/submittedAt and submitted/revision_requested/
accepted status. A reviewed delivery may carry revision text/actor/time or acceptance
actor/time. Resubmissions append rather than overwrite earlier handovers. Optional
`deliveryEvents` joins workspace activity. orderStore submitDelivery/requestRevision/
acceptDelivery methods guard current actors, lifecycle and latest delivery IDs,
using in-memory retry keys. Acceptance sets completedAt and completed status only;
agreed amounts, source/participant IDs and serviceTerms remain unchanged. These
records are not file storage, payment events or production audit/authentication.

### Phase 1 order collaboration state (24 October 2026)

`orderWorkspaceStore` stores per-order immutable requirements (text, sample IDs,
savedBy/savedAt, version), messages (order/sender IDs, safe display name and role,
text, sample IDs, createdAt), and workspace events (label, actor/time). It is
separate from orderStore and exposes stable getSnapshot/subscribe plus guarded
read/saveRequirements/sendMessage/actionError operations. Requirements use expected
versions; sends use sender/order-scoped retry keys. The current order lookup is
rechecked on every read/mutation. Samples carry metadata only, never files/URLs.
This is session-memory demonstration, not a secure backend or persistent messaging.
Order financial fields and historical serviceTerms are never rewritten here.

### Service-order confirmation snapshot (24 October 2026)

Service orders retain source/participant/package/extra IDs, agreedAmountEGP and
optional deliveryDays. New simulated orders also carry immutable `serviceTerms`:
service title/description, package name/scope/deliverables/price/days and selected
extra title/scope/price/days snapshots. Older fixture orders may omit those terms;
never substitute current listing text as historical terms. No payment credentials
or real personal files are stored. `createFromService` reads current service data
through an injected getter (avoiding an orderStore/serviceStore import cycle),
checks a reviewed-terms revision and uses client-scoped in-memory request keys for
idempotency. Revision strings are consistency checks, not secure authorization.

### Phase 1 service-management state adapter (24 October 2026)

`features/services/serviceStore.js` maintains immutable Service, ServicePackage and
ServiceExtra snapshots with `getSnapshot()` / `subscribe()`. `save(values, session,
existingId, submissionId)` validates and updates owned terms or creates one private
draft per creation token; `transition(id, session, action)` rechecks publish/pause/
remove eligibility. Default service selectors and reactive public/owner screens
use this adapter; explicit data arguments remain supported. IDs, ownership and
created timestamps cannot be overwritten through form fields. Linked order terms
are protected by blocking editing/removal, while pause preserves related records.
Runtime student adapters expose only ID/displayName. This is memory-only demo state,
not a database, authenticated API or persistent session. Existing contracts remain.

## 1. Purpose

Describe the conceptual records required by the platform.

These models are derived from SRS features but are not a finalized database schema or approved Prisma implementation.

## 2. Core Entities

**Current demo acceptance/order linkage:** proposalStore delegates acceptance to
projectStore, which rechecks owned open-project eligibility and creates a linked
order in orderStore before selecting the project. The proposal is then marked
accepted. A project can have one order in this demo; repeated acceptance of the
same proposal returns that order. Other proposals are not automatically rejected.
Order records retain project/proposal IDs and participant IDs and copy the agreed
price plus optional `deliveryDays` estimate. `awaiting_payment` does not mean any
payment or delivery-start event occurred. Default order selectors use live snapshots;
all changes are immutable and memory-only. Production transactions/persistence are
not implemented by this synchronous frontend workflow.

**Current Phase 1 project draft representation:** private in-memory drafts are
separate from public `Project` records. Each draft has `id`, `clientId`,
`status: "draft"`, `createdAt`, `updatedAt`, and `values`. `values` allowlists
the editor's text fields (`title`, `description`, `scope`, newline-separated
`deliverables`, `categoryId`, `budgetEGP`, `deadline`) and `requiredSkillIds`.
Incomplete budgets/dates remain form strings until publication validates and
normalizes them. Publishing preserves the ID and creation time and replaces the
draft with a complete open Project. Public edits use immutable in-memory overrides
merged by ID; original fixture records remain unchanged. Neither structure defines
a production persistence schema.

| Entity | Purpose |
|---|---|
| User | Account identity and status |
| Role | Assigned access role |
| Permission | Authorized action |
| Profile | Public/private profile details |
| Skill | Skill classification |
| PortfolioItem | Work sample |
| VerificationCase | Identity verification review |
| Project | Client-posted work |
| Proposal | Student offer for a project |
| Service | Student-published service |
| ServicePackage | Priced package |
| ServiceExtra | Optional addition |
| Order | Project or service engagement |
| OrderMilestone | Progress stage |
| Message | Order-related communication |
| Attachment | Protected or public file reference |
| Delivery | Submitted work |
| Review | Rating and feedback |
| Payment | Payment attempt or record |
| EscrowRecord | Simulated/approved escrow status history |
| Refund | Refund request and decision |
| Payout | Freelancer payout record |
| SupportTicket | Support request |
| Dispute | Formal disagreement |
| CommitteeCase | Assigned administrative review |
| Notification | User notification |
| AuditEvent | Administrative/system action history |
| AIFeedback | Feedback about an AI-assisted output |

## 3. User

### Session persistence — Task 2 part 6

User.sessions now relates one user to many Session records in the backend schema.

| Session field | Meaning |
| --- | --- |
| id | Server-generated UUID primary key |
| userId | Required UUID foreign key to User; user deletion cascades to sessions |
| tokenHash | Unique SHA-256 hash of a random 32-byte token; no raw token stored |
| createdAt | Database creation timestamp |
| lastSeenAt | Last successful server activity timestamp |
| expiresAt | Server-assigned absolute expiry, initially 8 hours after creation |
| revokedAt | Nullable server-side revocation timestamp |

Indexes cover userId and expiresAt as well as unique tokenHash. Initial idle expiry
is 30 minutes; refreshing lastSeenAt never extends expiresAt. Resolution reads current
account fields instead of storing a second role/status snapshot. No device/IP or
user-agent data is collected. This entity is never part of public profile data.
Migration `20261217190000_add_sessions` was first applied to the local test database;
remote deployment was completed in Task 2 part 7; local development remains pending.
Part 7 also adds cookie issuance; protected-request HTTP middleware remains pending.
Additional migrations `20261217200000_protect_auth_tables` and
`20261217201000_restrict_auth_table_grants` enable RLS on User/Session and revoke
PUBLIC/anon/authenticated table privileges. They add no browser access policies.
The trusted backend role owns/bypasses RLS; all application authorization remains
the responsibility of Express. Remote checks confirmed both flags and denied
browser privileges without exposing records. No fields were added by these guards.

### Initial Phase 2 schema — 17 December 2026

`backend/prisma/schema.prisma` defines a `User` model. Initial migration
`20261217150219_init_users` creates the table, role/status enum types and unique
email index, and has been applied to the local development database. It has a UUID ID, first/last names,
unique email, required password hash, explicit role, separate account and
verification statuses, optional country and agreement timestamp, email
subscription preference and creation/update timestamps. Display name is derived
from first/last names, rather than stored twice.

Current user direction limits backend roles to `STUDENT`, `CLIENT`, `ADMIN`
(Super Admin); committee implementation is deferred, not removed from the SRS.
Account states mirror the current frontend concepts: active, suspended, banned,
deactivated. Verification states mirror pending, approved, rejected,
resubmission requested and escalated. Backend enums are uppercase; future API
mapping must preserve frontend `super_admin` and lowercase status contracts.
Defaults are active account and pending verification, with no default role.
This defines vocabulary only, not approved status-transition policies.

See [backend schema notes](../../backend/README.md#user-schema-and-initial-migration)
for validation, privacy and registration-service requirements still to implement.
The shared backend client uses the Prisma 7 `prisma-client-js` generator for
CommonJS JavaScript. Client generation changes no database records; a read-only
User count check initially passed with 0 users on 17 December 2026. The local
seed now supplies 3 fictional users with fixed UUIDs and salted scrypt password
hashes. Student/Client retain active/pending defaults; the seeded Admin is
explicitly active/approved per current user direction. Repeated seeding preserves
existing records, password hashes and statuses and creates no duplicates. This
does not migrate existing frontend mock identities or marketplace references.

Suggested attributes:
- `id`
- `email`
- `displayName`
- `role`
- `accountStatus`
- `verificationStatus`
- `createdAt`
- `updatedAt`

Production credentials must not be represented as plain-text password fields.

Task 02 keeps credential-free user/session records and a separate private in-memory password map in `features/auth/mockAuth.js`. Registered demo accounts add a normalized email to account metadata only. Runtime fixture emails reserve `<id>@example.test`; fixture source records remain unchanged. New account IDs use a collision-checked `registered_` sequence scoped to the provider's lifetime. Refresh removes registered accounts and password changes. This frontend-only demonstration does not define production credential storage. See [Authentication — Task 02](../06-MODULES/AUTHENTICATION.md#task-02-mock-authentication).

Task 01 adds the Phase 1 `MockUser` and `MockSession` JSDoc contracts in `frontend/src/features/auth/session.js`, with fictional accounts in `frontend/src/data/fixtures/users.js`. Existing marketplace participant IDs are preserved. Account activity and verification status are separate; the session is memory-only. See [Authentication — Task 01](../06-MODULES/AUTHENTICATION.md#task-01-routingsession-foundation) for the vocabulary and provider interface. This does not change Member 2's marketplace contracts or define a production user schema.

New registrations compose the existing display name from the two name fields. The private in-memory account record also holds the selected country, optional email preference and prototype agreement flag. The session keeps its existing identity and access fields.

## 4. Profile

Suggested attributes:
- `id`
- `userId`
- `headline`
- `bio`
- `skills`
- `availability`
- `portfolioItems`
- `profileImage`
- `ratingSummary`

Public profiles must not expose sensitive identity-verification images.

## 5. Project

Suggested attributes:
- `id`
- `clientId`
- `title`
- `description`
- `scope` (optional detailed project brief in Phase 1 mock records)
- `deliverables` (optional list of expected outputs)
- `requiredSkills`
- `budgetEGP`
- `deadline`
- `status`
- `createdAt`

## 6. Proposal

Suggested attributes:
- `id`
- `projectId`
- `studentId`
- `priceEGP`
- `deliveryTime`
- `coverMessage`
- `attachments`
- `status`

## 7. Service and Package

### Service
- `id`
- `studentId`
- `title`
- `description`
- `category`
- `status`

### Package
- `id`
- `serviceId`
- `name`
- `priceEGP`
- `deliveryTime`
- `includedFeatures`

### Extra
- `id`
- `serviceId`
- `title`
- `additionalPriceEGP`
- `additionalTime`

Package names and exact pricing rules remain subject to later decisions.

## 8. Order

Suggested attributes:
- `id`
- `clientId`
- `studentId`
- `sourceType` — project or service
- `sourceId`
- `agreedAmountEGP`
- `status`
- `createdAt`
- `completedAt`

Each order must identify its originating marketplace flow.

## 9. Payment and Escrow

### Payment
- `id`
- `orderId`
- `amountEGP`
- `providerReference`
- `status`
- `createdAt`

### EscrowRecord
- `id`
- `orderId`
- `amountEGP`
- `status`
- `recordedAt`

### Refund
- `id`
- `orderId`
- `amountEGP`
- `reason`
- `status`

### Payout
- `id`
- `orderId`
- `amountEGP`
- `status`

These entities represent conceptual future records. Phase 1 uses mock data.

Current service checkout demonstration: the canonical `orderStore` saves an
immutable, memory-only `initialPayment` receipt on a service order and atomically
advances its status to `in_progress`. `checkoutStore.js` derives payment snapshots
from this order source, including dynamically created service orders, linked to
order, service, client and student IDs. Fields include `servicePriceMinor`,
`amountPaidMinor`, `remainingMinor`, `feeMinor`, `escrowHeldMinor`, `releasedMinor`,
`paymentDate`, `paymentMethod`, optional masked `last4`, `demo`, `serviceStatus`,
`paymentStatus`, `escrowStatus`, `completedAt` and `workProgress`. All amount fields
use integer EGP minor units. A successful initial record has In Progress service,
partially-paid/held payment and held escrow statuses, zero release and work
progress, and no completion date. Those receipt fields describe funding time;
current status and completion come from the order, including later delivery and
acceptance. Receipt balances do not imply automatic release on completion.
Marketplace seed records are never mutated. Real card data is excluded. Route
navigation retains records; reload clears them. See
[Checkout and Payment UI](../06-MODULES/CHECKOUT_PAYMENT_UI.md).

**Money storage recommendation:** Use exact decimal or integer minor-unit values in the eventual backend, rather than floating-point arithmetic. This is an engineering recommendation, not a finalized database decision.

## 10. VerificationCase

Suggested attributes:
- `id`
- `userId`
- `documentType`
- `status`
- `reviewerId`
- `decisionReason`
- `createdAt`
- `reviewedAt`

Protected evidence should be managed separately from public profile information.

**Implemented (Phase 2, simulated evidence):** one row per attempt. Fields: `id`,
`userId`, `attempt` (unique with `userId`), `documentType` (`MIU_STUDENT_ID` |
`GOVERNMENT_ID`), `status` (the `VerificationStatus` enum), `consentVersion`,
`consentAcceptedAt`, `evidence` (a simulated descriptor, never image data), `reviewerId`,
`decisionReason`, `reviewedAt`, timestamps. A partial unique index allows one
`PENDING`/`ESCALATED` row per user. Review, assignment and escalation use a `ReviewCase`
with `subjectType = "VerificationCase"`. No client affiliation field exists because no
approved method distinguishes MIU-connected from external clients (OD-18). Details:
[Member 1 verification](../07-HANDOVER/MEMBER1_BACKEND_VERIFICATION.md).

## 11. CommitteeCase

Suggested attributes:
- `id`
- `committeeType`
- `relatedEntityType`
- `relatedEntityId`
- `assignedTo`
- `status`
- `priority`
- `decision`
- `decisionReason`

## 12. AuditEvent

Suggested attributes:
- `id`
- `actorId`
- `action`
- `entityType`
- `entityId`
- `timestamp`
- `reason`

Audit records should support traceability and appropriate retention.

## 13. Conceptual Relationships

```mermaid
erDiagram
    USER ||--o| PROFILE : has
    USER ||--o{ PROJECT : posts
    USER ||--o{ PROPOSAL : submits
    USER ||--o{ SERVICE : publishes
    PROJECT ||--o{ PROPOSAL : receives
    SERVICE ||--o{ SERVICE_PACKAGE : contains
    SERVICE ||--o{ SERVICE_EXTRA : offers
    USER ||--o{ ORDER : participates
    ORDER ||--o{ MESSAGE : contains
    ORDER ||--o{ DELIVERY : receives
    ORDER ||--o{ PAYMENT : records
    ORDER ||--o{ REVIEW : receives
    USER ||--o{ VERIFICATION_CASE : requests
    USER ||--o{ NOTIFICATION : receives
```

This diagram is conceptual and does not define database constraints.

## 14. Data Integrity Rules

- Use stable unique identifiers.
- Enforce valid references between records.
- Record status transitions consistently.
- Use EGP for all monetary records.
- Maintain transaction history.
- Avoid duplicate critical financial operations.
- Restrict sensitive evidence access.
- Preserve meaningful audit history.

## 15. Phase 1 Fixture Requirements

Mock data should include:
- Students and clients
- Super Admin and five committee roles
- Open and completed projects
- Multiple proposal statuses
- Published and paused services
- Different service packages
- Orders with realistic progress states
- Sandbox transactions
- Verification cases
- Disputes and support tickets
- Reviews and notifications

Use fictional identities only.

### Current Member 2 frontend foundation

The frontend now has JSDoc marketplace contracts in `frontend/src/data/contracts.js`,
provisional status constants, and a small deterministic fixture in
`frontend/src/data/fixtures/marketplace.js`. It demonstrates an open project,
an accepted proposal linked to a project order, and a service package with an
extra linked to a service order. The participant summaries are fictional
integration references, not full account or profile records. The fixture is
checked for broken references and EGP totals by local tests. Marketplace
selectors support text, category, skill, and status filtering. Shared EGP and
date formatters provide consistent display values. These are mock records
only; no marketplace screen, persistence, payment, or escrow is implemented
by this foundation.

## Related Documents

### Phase 2 Task 6 communication persistence

- OrderMessage: order/sender, per-order sequence, text, request key/fingerprint,
  creation time; unique order/sequence and order/sender/key.
- OrderAttachment: order/owner, unique PrivateFile, optional bound message,
  upload key/fingerprint/time; private bytes use purpose ORDER_ATTACHMENT.
- OrderMessageRead: order/user composite key, last displayed sequence/time;
  monotonic cursor.
- Notification: recipient, kind, unique recipient/event key, optional order,
  creation/read time. No message body or evidence.
- Profile.data.settings.notifications: private validated Boolean values,
  omitted from public profile/summary serialization.

The additive migration enables RLS/revokes direct browser grants on all four
tables. See [Task 6](../07-HANDOVER/MEMBER1_BACKEND_TASK6.md#persistence-and-rollout).

- [SRS](../01-PROJECT/SRS.md)
- [Business Rules](../02-REQUIREMENTS/BUSINESS_RULES.md)
- [API Contracts](API_CONTRACTS.md)

## Freelancer discovery read model — Phase 1

### Phase 2 Task 5 private settings and derived visibility

`Profile.data.settings.account|privacy|preferences` stores validated private
workspace values. `data.preferences` mirrors language/appearance for the
existing account adapter; preference saves update both representations.
Public profile serialization excludes both containers. Derived public
`searchIndexable`/`allowClientMessages` combine publication, active status and
privacy settings. `presence.online` uses valid sessions seen within five
minutes; opt-in `lastActiveAt` uses the latest session timestamp. These are
read models, not new persisted columns. M5 summary fields are unchanged.

Removing a portfolio image nulls `PortfolioItem.fileId` and sets
`PrivateFile.deletedAt`; the portfolio record survives. Replace/remove/delete
serialize per owner and audit committed changes. No migration is required.

The directory derives `{ id, displayName, services, skills, startingPriceEGP }` from published services and the marketplace public participant adapter. `services` contains matching `{ service, package }` pairs; `skills` contains their declared tags; `startingPriceEGP` is the minimum valid matching package price or `null`. It stores no profile edits, hourly rates, ratings, availability, identity evidence or authentication fields. Filters apply to the same service before grouping by provider. See [Freelancer Discovery](../06-MODULES/FREELANCER_DISCOVERY.md) for the pending Member 5 identity dependency.
