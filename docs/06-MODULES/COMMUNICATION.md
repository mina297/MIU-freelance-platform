# Order communication — Phase 2

Current provider follow-up supersedes the earlier email/AI limitations below:
durable Resend notification mail, independent channel preferences and daily
unread-message reminders are implemented behind deployment flags. Groq chatbot
and participant translation are connected through the backend, awaiting a
user-supplied key/model for live use. See
[current handover](../07-HANDOVER/MEMBER1_PROVIDERS_AND_POLICY.md).

Member 1 implements participant-only messages, private attachments, in-app
notifications, unread state and private saved preferences. Requirements:
FR-S10, FR-C10, FR-S16, FR-C17 and FR-X01–FR-X05. FR-S15/FR-C16 retain the
existing simulated assistant and manual support; no external translation or
AI provider is approved or claimed.

The backend checks active account, role and the order's client/student IDs.
Admin/committee roles do not receive blanket conversation access. Suspended
sessions are denied. Completed/cancelled orders retain readable history but
reject new sends/uploads. Identical committed requests can be replayed safely.

Messages identify the sender and preserve text. Up to three files per message,
10 MiB each, support PNG/JPEG/WebP, PDF and UTF-8 text with server-side byte
checks. Private storage keys never enter responses. Staged uploads are
owner-only and recoverable after refresh; sent files are available to both
participants through audited downloads. Downloads force attachment/octet-stream
with no-store and nosniff. This is not malware scanning. Owners can retire
unused uploads; automatic expiry is not implemented.

Stable request keys, order-row locking and unique constraints prevent concurrent
duplicates. Message, attachment binding, recipient alert and audit commit
together. Read cursors advance only through a displayed message. Alerts contain
event type/time/destination, never message text or evidence. Event keys prevent
duplicate alerts on retries. Supported producers are messages, new orders,
delivery/revision/completion and verification outcomes. Relevant preferences
suppress new alerts without deleting messages/history. All original preference
controls persist; email delivery, reminders and other event producers remain
unavailable.

Delivery acceptance commits the completion status and notification together,
then calls Member 3's escrow acceptance handler. If that handler fails, repeating
acceptance retries the escrow handoff without duplicating the completion alert.
The order summary uses the shared `/payments/:orderId` route from `main`.

UUID-backed order routes reuse existing summaries, cards and four workspace
tabs. Legacy fictional IDs retain their demo behavior. The remote delivery tab
reads M2's saved history; delivery action forms and checkout remain integrations
for their owners. Coordination notes use M2's endpoint without changing frozen
terms. No CSS or page redesign accompanies this change. Sends/preferences update
immediately, recover on failure and show retry feedback. Notification state is
account-scoped memory cleared on logout/account change.

See [Task 6 handover](../07-HANDOVER/MEMBER1_BACKEND_TASK6.md) for contracts,
executed validation and remaining dependencies.
