# Stripe test checkout

Stripe sandbox integration for FR-C09, FR-C13, NFR-10, NFR-13 and NFR-14.
Live keys are rejected. Escrow releases/student payouts remain simulated ledger
operations; Stripe Connect and bank transfers are absent.

## Differences from the reference

| Reference | MIU adaptation |
| --- | --- |
| Currency | EGP only, stored as integer piastres. |
| Shipping | Digital freelance work: no address, shipping fee/threshold, inventory or cart. |
| Stack | React/JavaScript/Vite and cookie sessions; Express 5/CommonJS, Prisma/PostgreSQL. Resource APIs use `/api/v1` and `{ data }`. |
| UI | Shared MIU cards/inputs/buttons, crimson tokens, responsive two-column summary, English/Arabic and inherited RTL. |
| Order creation | Existing project/service order and saved terms are created before payment. Checkout funds the next 50% instalment; it never creates another order or reprices from a changed listing. |
| Data model | Existing `Order.terms` is the item snapshot. `Payment.provider = STRIPE_TEST`, unique `providerRef` is the PaymentIntent ID; nullable `stripeTransactionId`, `paidAt`, `paymentDetails` store charge ID, settlement time and brand/last4 only. Existing Order/Payment/Escrow states remain authoritative. |

## Navigation and endpoints

**Review and pay** beside an order in `/payments` opens the client-only
`/payments/:orderId/checkout`. The detail page also offers **Continue to Stripe
checkout**. Existing route guards prompt sign-in. The page loads saved order
terms, its current escrow and Stripe configuration, with loading, unavailable,
no-payment-due, unconfigured-provider and network-error states. Stripe Elements
owns card-number/expiry/CVC fields; the application never receives raw card data.

- `GET /api/v1/payments/stripe-config` → `{ data: { enabled, publishableKey } }`.
- `POST /api/v1/orders/stripe-intent`, `{ orderId }` →
  `{ data: { clientSecret, paymentIntentId, amount, currency, status } }`, amount in piastres.
  Locks the owned order, computes the next instalment from saved agreement/state,
  reserves an attempt and creates/retrieves one idempotent card-only PaymentIntent.
  Status allows an already-succeeded intent to proceed directly to reconciliation
  after reload, without calling card confirmation again.
- `POST /api/v1/orders/stripe-confirm`, `{ paymentIntentId }`: checks ownership,
  test mode, metadata, currency, `succeeded`, and the DB instalment amount, then uses
  the existing transactional ledger/escrow/order funding operation. Repeats return
  the same order/payment references.
- `POST /api/webhooks/stripe` (alias `/api/v1/webhooks/stripe`): explicitly mounted
  before JSON/session routers, raw JSON and Stripe signature verification. Success
  returns 200 `{ received: true }`; bad/missing signature 400; handler failure 500.
  Succeeded and payment_failed events reconcile the same payment as confirmation.

Metadata includes `orderId`, `paymentId`, `userId`, and the account email read from
the database, plus `platform=MIU_FREELANCE`. The user explicitly approved reusing
the existing electra sandbox for MIU. Events belonging to other projects are
acknowledged without entering MIU's ledger or causing provider retries.
An early webhook can find the reserved payment before its Stripe ID
has been saved. A unique settlement event and guarded status transition prevent
duplicate transactions/escrows. Settlement failures roll back the ledger and order;
Stripe retries the webhook. No physical-stock deduction/refund workflow applies.

Declines record FAILED on the reserved attempt without a successful ledger entry.
Retrying the same intent can settle atomically from PENDING or FAILED; late failure
cannot undo SUCCEEDED. Retryable/open intents block cancellation and a second
intent. After Stripe succeeds, a lost confirmation response retries only server
confirmation. A reload also reuses the reserved intent; the webhook needs no open
browser. There is no automated abandonment/expiry job yet: reserved abandoned
intents need operational reconciliation.

Existing authorized cancellation/dispute refund paths request an idempotent Stripe
test refund before recording REFUNDED. If Stripe refunds but the DB transaction
fails, retry the same action to reconcile with the same payment-specific refund
key. Pending/failed provider refunds cannot be recorded as completed refunds.
Legacy simulated `/payments/checkout` and `/payments/provider-events` return 410 in
the application. The old adapter remains for isolated regression tests.

## Setup and provider acceptance

1. Set the five variables in `backend/.env.example` in your local backend env:
   `STRIPE_SECRET_KEY=sk_test_...`, `STRIPE_PUBLISHABLE_KEY=pk_test_...`,
   `STRIPE_WEBHOOK_SECRET=whsec_...`, `STRIPE_CURRENCY=egp`,
   `APP_URL=http://localhost:5173`. Never commit keys. APP_URL documents the frontend
   origin; the existing AUTH_ALLOWED_ORIGINS remains the session/CSRF authority.
2. Install dependencies in backend/frontend. From backend run
   `npx prisma generate` and `npx prisma migrate deploy` against the intended DB.
   Never use migrate reset/dev/db push on shared Supabase. The new nullable Payment
   details migration was deployed on the configured shared database during the
   requested activation follow-up, using `prisma migrate deploy`. It was the only
   pending migration.
3. Start backend (default **3099**) and Vite (5173). Restart backend after env edits.
4. From backend run `npm run stripe:listen`. The installed official `@stripe/cli`
   reads the test key from local env, forwards only success/failure PaymentIntent
   events to the backend port (3099 by default), saves its signing secret in `.env`,
   and requests a reload of the existing development watcher. Keys are redacted
   from listener output. Keep this command running while testing. With an existing
   globally configured CLI the equivalent is `stripe listen --events
   payment_intent.succeeded,payment_intent.payment_failed --forward-to
   localhost:3099/api/webhooks/stripe` (use 3000 instead if PORT=3000).
5. Sign in as a client, create an order and open Payments → Review and pay. Use
   fictional contact details, a future expiry and test CVC. Test
   `4242 4242 4242 4242` for success and `4000 0000 0000 0002` for decline.
   Confirm twice: there must still be only one funded instalment.

References: [card confirmation](https://docs.stripe.com/js/payment_intents/confirm_card_payment),
[webhook signatures](https://docs.stripe.com/webhooks/signature),
[Stripe test cards](https://docs.stripe.com/testing).

## Verification boundaries

Backend tests use real SDK signatures and the actual app mount, with fake
Stripe/Prisma I/O: preparation/confirmation replay, metadata/amount/owner checks,
decline/retry, safe masked details, rollback and 400/500 webhook paths. Frontend
tests cover submit ordering, stale amounts/currency, declines, network loss,
confirmation-only retry and guarded routes. Existing finance regressions also run.

Recorded checks: initial backend full suite 460/460; final focused Stripe/payment/
escrow suite 67/67. Initial frontend full run 566/567 exposed three missing Arabic
dictionary keys; these were added, and the final checkout/route/language run passed
14/14, including dictionary parity and all routes in both languages. The full
frontend suite was not repeated after that correction. Frontend lint/build and
Prisma client generation passed; Vite retains its existing large-chunk advisory.

These model/HTTP checks do not prove PostgreSQL concurrency or 3DS acceptance.
The initial browser inspection was blocked by the unavailable browser access host; the follow-up used
native Chrome access to identify the literal placeholder URL and open Payments.
No remote test records were created. The activation follow-up applied the reviewed
Stripe details migration and verified all three added columns plus a Payment read.
The follow-up route/language checks passed 8/8; the frontend build and focused lint
also passed.

Activation follow-up: a literal `/payments/:orderId/checkout` URL contains a route
placeholder, not an actual order ID. Invalid IDs now show a direct link to choose
an order from Payments instead of sending invalid lookup requests. Open the
payable order's **Review and pay** action to use its saved UUID. Stripe activation
requires the account owner's own test keys; public/sample keys cannot replace them.

### Completed sandbox activation

The approved sandbox's existing test keys are now configured only in ignored
`backend/.env`; the temporary transfer file was removed. A real Stripe API read
confirmed test mode. `/api/v1/payments/stripe-config` returns enabled, and the local
webhook listener is running. A correctly signed other-project event was verified
against the actual backend and acknowledged with 200 without a database write.

`npm run test:stripe:sandbox` passed against Stripe's real test API and the real
CLI webhook forwarding, using fictional in-memory orders and no database writes:
Visa success, decline, retry of the same intent, duplicate confirmation, amount
tampering and bad signature. All successful smoke-test payments were refunded;
Stripe retains their sandbox audit records. This is an explicit opt-in network
check and is excluded from ordinary `npm test`.

The Stripe client pins API version `2025-02-24.acacia` to preserve the requested
card-only `payment_method_types` contract; the newer SDK default rejected that
parameter in the initial network check. See [API versioning](https://docs.stripe.com/api/versioning).
The subsequent network check passed with the pinned contract.

Initial native Chrome inspection confirmed the client's Payments page loaded
normally with no orders. The requested demonstration below subsequently created
one sample order. Full browser card entry, 3DS, mobile and assistive
technology acceptance remain separate from the successful API/webhook checks.

### Requested browser demonstration

At the user's request, `node scripts/create-checkout-demo.js` creates/reuses a
clearly labeled fictional student provider and **Stripe checkout demo - test
service**, with one EGP 200 package. It uses the existing service validation and
publication operations, preserves existing accounts/roles/verification and prices,
and creates no order itself. The fictional provider retains PENDING verification;
no identity check is claimed.

The user explicitly requested placing this sample order from the current client
account. Native Chrome ordering created one AWAITING_PAYMENT order, then its
Continue to Stripe checkout action opened the real order's checkout. Customer
fields, mounted secure number/expiry/CVC frames, EGP 200 summary and **Pay EGP 100**
were visually verified. The sample order is retained for the requested preview;
no card was entered and no payment was submitted. Unlike transient acceptance
tests, this is an intentionally retained user-requested demonstration fixture.
