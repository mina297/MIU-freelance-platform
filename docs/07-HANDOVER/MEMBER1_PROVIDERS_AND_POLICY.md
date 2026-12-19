# Member 1 — providers, notification delivery and approved verification policy

## Provider correction — Groq

The user selected Groq's free-tier service in place of Grok. The adapter,
frontend/provider discriminator, consent/error text, fixtures, environment names
and config-check script now use Groq exclusively. The backend uses Chat Completions
with messages/max_completion_tokens, accepts slash-containing model IDs, reads
GROQ_API_KEY/GROQ_MODEL and rejects truncated/tool-call/malformed replies.
Grok/XAI credentials are not reused. No migration, CSS, payment or verification
policy change is required. Earlier test totals below describe the preceding
milestone; this correction is verified separately. See
[current setup](../05-DEVELOPMENT/GROQ_SETUP.md).

Correction validation: 5/5 focused backend/config tests, 10/10 real local
communication integration tests and 29/29 frontend assistant/communication
tests passed. Frontend lint/build passed with the existing chunk-size advisory.
The browser journey was not rerun for this provider-only correction; earlier
browser results below used the previous provider double. No real Groq call was
made: configuration check confirmed the private GROQ_API_KEY is still missing.
AI_PROVIDER and the example text model are prepared locally; existing Groq
credentials/model values were preserved. No CSS, database migration, commit or
push was made for this correction.

## Approved team direction

The user clarified that clients may be MIU-connected or external, chose three
total attempts with senior human review after the limit, and deletion of
evidence 30 days after the final decision. The user selected Groq for the
chatbot and authorized one recovery email to their own recipient; they then
confirmed inbox receipt. No recipient address/token is recorded here. The
reset link was not opened or password changed by the agent.

These decisions supersede earlier OD-18/OD-19 and client-provisional-path
notes for the implemented simulated workflow. Actual biometric processing
and any external identity vendor remain unapproved and disabled.

## Implemented behavior

- Clients select MIU/EXTERNAL in the existing form. MIU clients use the new
  MIU_ID document type; external clients use GOVERNMENT_ID. Students retain
  MIU_STUDENT_ID. Self-declaration is explicit, persisted per attempt and shown
  to the assigned reviewer; it never grants university affiliation or bypasses
  committee approval. Older API clients without a declaration keep the neutral
  government-ID path and remain unclassified, rather than silently external.
- Three attempts total. On attempt three, a reviewer's request for another
  submission becomes ESCALATED in the same audited transaction. No fourth case
  can be created. Super Admin must choose a final decision at the limit.
- A final APPROVED/REJECTED decision schedules all of that account's attempt
  evidence for deletion 30 days later. The periodic worker redacts the simulated
  evidence JSON and audits deletion atomically, retaining attempt/decision
  history. Pending/escalated cases are not expired. Real private files/provider
  records are not handled by this simulated-only policy and require future
  integration before actual identity processing is allowed.
- Groq Chat Completions adapter, public config/chat endpoint and participant-only
  message translation endpoint are implemented. Missing key/model/provider
  configuration fails closed. Existing canned public/FAQ guidance remains
  available. Explicit text-sharing consent, bounded input/history/output,
  strict origin checks and shared IP/account/global rate budgets apply.
  Only selected message text or the chat text/history reaches Groq; no tools,
  files, account lookup, automatic actions, web search or response IDs are used.
- NotificationEmail is a private transactional outbox. Message/decision domain
  transactions enqueue rather than waiting for the mail provider. Email and
  in-app channel preferences act independently; relevant event preferences
  apply to both. The worker rechecks active account/current preferences before
  sending. Private email contains a generic event title and signed-in app link,
  never message bodies, documents or reviewer reasons.
- Resend retries freeze the payload and use a stable job-based idempotency key.
  Jobs have a 60-second claim lease and SKIP LOCKED coordination. Backoff is
  bounded to eight attempts and stops by 23 hours from first dispatch, within
  Resend's documented 24-hour idempotency window. Status is provider acceptance,
  not proof of inbox delivery. Sent/failed jobs are durable; no webhook-based
  delivery/open tracking is claimed. Failed/revoked-address jobs do not silently
  resume after the retry window.
- Unread messages older than 24 hours can generate one reminder per
  order/recipient/UTC day. Terminal orders and suspended accounts are excluded.
  Event keys deduplicate repeated worker runs. Delivery-deadline reminders and
  unrelated event producers remain deferred; no deadline is inferred from an
  estimate. Worker ticks at startup and once per minute while the backend runs.

## Configuration and rollout

Groq setup is in [GROQ_SETUP.md](../05-DEVELOPMENT/GROQ_SETUP.md). It is not live
until a user-supplied API key and available model are configured. No real Groq
call was made during this change.

For external notification mail set `NOTIFICATION_EMAIL_ENABLED=true` with the
existing RESEND_API_KEY, MAIL_FROM and trusted APP_ORIGIN. Enable unread reminders
with `NOTIFICATION_REMINDERS_ENABLED=true`. Restart the backend after edits.
Resend's development sender may restrict recipients until the sender domain is
verified. Recovery mail is separate and its existing security policy is retained.

The private local environment was prepared with email/reminder flags enabled
where not already explicitly set, a small default AI daily budget, and canned
mode until Groq is configured. Existing keys/model values were preserved.
DIRECT_URL now uses verify-full and the existing trusted CA. Both migrations
were deployed successfully with guarded history/checksum/RLS/grant checks.
Restart the backend to load the private environment changes. The temporary
recovery server and browser preview were stopped; seven existing local users
and verification states were preserved during fixture cleanup. The PostgreSQL
test cluster remains running.

Migrations:
`20261219100000_notification_delivery_verification_policy` and
`20261219101000_verification_attempt_retention`. They add MIU_ID, retention
columns and the private email queue, and backfill retention timestamps from
existing final decisions. RLS/browser grants are restricted. No accounts,
orders or statuses are reset/seeded. Shared deployment status is recorded in
[DATABASE_ACCESS.md](DATABASE_ACCESS.md).

## Executed checks

- Backend full unit suite: 388/388 passed.
- Real local PostgreSQL suite: 46/46 passed, including MIU/external clients,
  three-attempt escalation, retention/audit/history, translation authorization,
  original-text preservation, mail rollback/deduplication/frozen retries,
  independent channel preferences and reminder suppression/deduplication.
- Frontend targeted assistant/verification/communication tests: 38/38 initially;
  the later adapter/widget/verification selection passed 29/29. Lint/build passed
  with the existing chunk-size advisory. No green full frontend suite is claimed.
- Browser with fictional local fixtures and a clearly fictional AI provider:
  consent gates network requests, response renders, sign-in clears guest history,
  MIU client selection/submission persists, translation leaves the original above,
  Arabic mobile layout at 390px has no horizontal overflow. Provider doubles do
  not establish real Groq behavior or billing. Native/screen-reader audit unrun.
- User confirmed receipt of the requested real recovery email; link use/password
  replacement remain user-operated. No other real-recipient mail was sent by tests.

The attached authentication-policy text was reference material, not a request to
replace existing authentication. Auth architecture/password rules were preserved;
AI budgets reuse the shared persistent rate-limit store. No CSS, branch, commit
or push was made. See provider documentation for service-specific limits:
[Groq](https://console.groq.com/docs/quickstart),
[Resend idempotency](https://resend.com/changelog/idempotency-keys).
