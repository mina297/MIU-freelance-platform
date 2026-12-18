# Member 1 — Phase 2 Task 6 handover

## Scope

Participant-only order messages/private uploads, notification inbox/unread
counts, optimistic actions with recoverable failures and saved preferences
are implemented. English/Arabic and existing layouts are retained; no source
CSS was changed. Both order types share communication operations.

Requirements: FR-S10, FR-C10, FR-S16, FR-C17, FR-X01–FR-X05. FR-S15/FR-C16
retain the simulated assistant/manual support boundary. External providers
remain deferred; no translated replacement overwrites original message text.

## API contract

Paths start with `/api/v1`, use existing protected cookie sessions/origin rules,
and never accept a client-chosen sender or notification recipient.

| Operation | Request/response |
| --- | --- |
| `GET /orders/:id/messages?after=0` | Participant-only, ascending sequence, 50 items; `{data,nextAfter,unreadCount}`. |
| `POST /orders/:id/messages` | `{text,attachmentIds?}` and `Idempotency-Key`; `{data,created}`; 201 new, 200 identical replay. |
| `POST /orders/:id/messages/read` | `{throughMessageId}`; `{ok:true,unreadCount}`; monotonic cursor, no later arrival acknowledged. |
| `GET /orders/:id/attachments` | Own live staged uploads only; `{data}`. |
| `POST /orders/:id/attachments` | Raw bytes, allowed Content-Type, encoded X-File-Name, Idempotency-Key; `{data,created}`. |
| `DELETE /orders/:id/attachments/:attachmentId` | Own staged upload only; retires file idempotently. Sent attachments are immutable. |
| `GET /orders/:id/attachments/:attachmentId/download` | Staged owner or sent-file participant; audited forced download, no storage key. |
| `GET /notifications?cursor=<id>&unread=true` | Optional filters, own events newest first, 25 items; `{data,nextCursor,unreadCount}`. |
| `GET /notifications/unread-count` | `{unreadCount}` scoped to caller. |
| `POST /notifications/:id/read` | Owner-only/idempotent; `{ok:true}`. |
| `GET /notifications/preferences` | `{data,emailDeliveryAvailable:false,remindersAvailable:false}`; original 14 Boolean keys. |
| `PATCH /notifications/preferences` | Student/client, nonempty subset of supported Boolean keys; same response as GET. |

Message text is required (1–2000 characters); three unique owned staged
attachments maximum. Keys are 8–100 ASCII letters/digits/dashes/underscores;
changed content under the same key returns 409. Decoded filenames are 1–120
characters without controls/path separators. Files are up to 10 MiB: matching
image MIME/signature, PDF header or valid UTF-8 without NUL. Ten live staged
uploads per owner/order maximum. Pagination never marks unseen gaps as read.

Foreign/missing records return 404; wrong role 403; invalid payload 422;
unsupported bytes 415; oversized request 413. Missing tables return safe
503 FEATURE_UNAVAILABLE; storage failure is recoverable. No private SQL or
storage details are exposed. Completed/cancelled orders reject new sends;
existing committed retries and history remain accessible to active participants.

## Persistence and rollout

`20261219090000_add_order_communication` adds OrderMessage, OrderAttachment,
OrderMessageRead and Notification with constraints/indexes, RLS and revoked
browser grants. It does not reset/seed/rewrite existing orders or users.
Preferences extend private Profile JSON; public serializers still exclude it.
Both local-test and shared-database migrations are applied. Shared deployment evidence lives
in [Database access](DATABASE_ACCESS.md). Check pending migrations/checksums
and preserve M3's applied finance migration history before deploying.

Optional domain notification hooks check table readiness before their existing
transaction and become no-ops before deployment. An absent Notification table
does not break unrelated order/verification operations.

## Cross-module dependencies

- M2: optional notification injection in order/delivery factories writes inside
  existing business transactions. Review shared-file edits. Frozen terms,
  prices and eligibility were not redefined. Remote delivery action forms
  remain M2's integration; saved history/requirements can be read. M2's existing
  requirement-note POST does not acquire message-send idempotency automatically.
- M3: verification outcomes emit private alerts. Admin dashboard wiring remains
  M3's responsibility; assuming it handled for this task does not certify its
  implementation/review. No M3 dashboard was modified. Support/finance and other
  producers require their own approved events using this deduplication contract.
- BR-06 marketplace route gates remain M2's separate dependency.
- External AI/translation, email delivery and reminder workers are not enabled.
  The existing assistant remains visibly simulated with human support available.

## Executed validation — 18 December 2026

- Backend unit suite: **384/384** passed.
- Full real PostgreSQL integration suite: **42/42** passed. Eight concurrent
  identical sends/four uploads create one result/alert; changed content conflicts;
  real downloaded bytes, outsider/wrong-role/cross-order denial, suspension,
  preference isolation, cursor safety, upload recovery/removal, RLS, audit
  rollback and transactional verification/delivery alerts are covered. A new
  app/Prisma client reads prior records; the integration object-store double
  survives that client replacement, not a full operating-system restart.
- Initial frontend order/profile/communication checks: **26/26** passed.
  Expanded communication/auth/session/settings/navigation checks: **55/55** passed.
  Final communication/order regression checks: **23/23** passed.
- Frontend lint and production build passed, with the existing chunk-size
  advisory. The complete frontend suite is not claimed to pass.
- Browser on isolated local backend/test DB/filesystem storage: own order list,
  client upload/send, refresh persistence, student receipt/download/reply,
  notification read/count and saved preference. Arabic RTL/390px mobile had no
  horizontal overflow. Injected delayed 500 showed immediate pending preview,
  retained draft/error and successful single-copy retry. Only fictional data used.
- Shared migration postchecks passed; the existing backend returned health 200
  and anonymous messages/notifications 401. Temporary browser fixtures/preview
  were removed, preserving seven existing local users and verification states.
  The pre-existing PostgreSQL test cluster was left running.

Limits: visible-tab polling/manual refresh, no WebSocket, no automated file
expiry/malware scanner, no external providers or email/reminder scheduler.
No full screen-reader/native-device audit. Saving an unsupported-event
preference does not imply that its producer exists. No commit/push was made.
