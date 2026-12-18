# MIU Freelance Platform Frontend

Authentication policy update: Reset disables immediately during processing;
other auth submit buttons remain natively enabled with per-action loading copy
while duplicate API calls are ignored. Every auth form disables during a server
429 cooldown, displays Retry-After remaining seconds and re-enables automatically.
No cooldown is stored in browser storage; backend limits remain authoritative.
See [the security policy](../AUTHENTICATION_SECURITY_POLICY.md).

This directory contains the React frontend for the MIU Freelance Platform,
with Phase 1 previews and incremental Phase 2 API connections.

## Email registration API — Task 2 part 9, 18 December 2026

Student/client email registration now calls `POST /api/v1/auth/register`. It saves
through the configured Express backend, then automatically signs in and opens
`/profile` after confirming the HttpOnly cookie session. Account creation and Login
use separate existing endpoints; credentials never enter browser storage. If
automatic sign-in fails after creation, a saved-account confirmation offers manual
Sign in without retrying registration. Google preview account creation is disabled.

## Remote accounts and profiles — Task 2 completion, 18 December 2026

Active account/profile routes no longer load browser accounts, mock identities or
saved profile edits. The provider removes the four legacy account/profile keys
from local/session storage on mount without importing their contents. Language,
appearance and other modules' demos are unaffected. Old preview helpers remain
isolated from the routed account/profile source.

Profiles now load/save through Express and Supabase, start empty/private, and
publish only by explicit owner choice. `/profile/edit` edits safe text, skills,
languages, HTTPS links and EGP rate; stale saves require reload. The security link
opens password change, active-session count and all-session sign-out. Profile
photos/portfolio uploads and other old demo settings are not presented as working
remote features; they require later module/storage integration.

Forgot/reset-password use backend single-use email links; no token means no reset
form. See [Resend setup](../docs/05-DEVELOPMENT/RECOVERY_EMAIL_SETUP.md).
The [Task 2 handover](../docs/07-HANDOVER/MEMBER1_BACKEND_TASK2.md) supersedes earlier
statements below that recovery/profile stores are still local or unavailable.

Start the backend on its default port 3099 and restart Vite after pulling the proxy
config. From the repository root, use separate terminals:

```powershell
npm --prefix backend start
```

```powershell
npm --prefix frontend run dev
```

Vite forwards `/api` to `http://127.0.0.1:3099` without rewriting the API path.
It preserves the browser Origin for backend checks. If Vite changes from port 5173
or you use another backend port, configure the intended proxy/origins accordingly.
Production hosting needs its own same-origin `/api` reverse proxy; Vite's proxy is
development-only. Never add DATABASE_URL or backend secrets to frontend variables.

The client validates the current Egypt country list, student university email and
matching backend input bounds. It displays field/duplicate errors, blocks repeated
form submissions, and clears password fields afterward. A 20-second timeout/lost
response is shown as unconfirmed, with no automatic retry or local fallback. Error,
success and persistence notices have Arabic translations. Other local authentication
forms retain their existing notices. See the
[module status](../docs/06-MODULES/AUTHENTICATION.md#task-2-part-9--frontend-email-registration).

Validation: 30 focused API/proxy, provider/render, route, Google-preview and language
tests passed, plus lint and build. The full run found the known public-footer copy
mismatch and two registration/localization assertions subsequently corrected and
retested by the focused suite. It is not claimed fully green. Live browser checks
were blocked by a Computer Use runtime error (kernel assets path missing); no
keyboard/mobile/visual acceptance or remote test account creation is claimed.

The Member 4 isolated previews now explore the team lead's marketplace visual direction:
burgundy heroes, rose-grey backgrounds, clearly outlined cards and rectangular controls.
`src/features/public/preview/marketplace-preview.css` is imported only by preview entries;
it does not restyle Member 1's home page or shared application screens. Review this direction
at `/m4-pages-preview.html` and `/shared-ui-preview.html` before adopting it in the app.

## Login and cookie sessions — Task 2 part 10, 18 December 2026

Login now calls Express, then confirms the HttpOnly cookie through `/api/v1/users/me`.
Refresh restores the current server account; route changes and returning to the tab
recheck it. Logout revokes the server session. Failed checks hide protected pages
and offer Retry; public pages remain available. Credentials and session tokens are
never copied to browser storage. Runtime data uses the backend's configured Supabase
database; a local PostgreSQL installation is not required to run the website.

Saved student/client accounts open `/profile`; provisioned staff follow authorized
return routes or their workspace. Fixture accounts cannot use ordinary Login.
Google completion is still a preview and first revokes any server session. Recovery,
password changes and account administration for saved accounts are unavailable;
profile edits, portfolios and other marketplace features still use prototype stores.
They are not migrated to Supabase by this authentication step.

Validation: all 38 focused API/controller/provider/render/proxy/route/Google tests,
lint and build passed. Read-only Supabase connection passed (0 users); no remote
test accounts were created. The new frontend-to-HTTP database integration test was
not run because optional isolated `.env.test` is absent. Existing database test
guards remain local-only; never point them at the runtime remote database. Browser
acceptance remains blocked by the Computer Use initialization issue noted above.
The earlier full-suite footer mismatch and build chunk-size warning remain open.

Part 11 validation: the same 38 focused tests, lint and build passed after adding
automatic sign-in. Provider checks assert Register → Login → current-user → profile
destination, safe fallback after failed Login, and no Login after duplicate-email
failure. Browser interaction acceptance remains pending; no remote test accounts
were created.
See [Authentication](../docs/06-MODULES/AUTHENTICATION.md) for current boundaries.

The public `/projects` route still displays the fictional Projects Catalogue preview. Other unimplemented features remain labeled placeholders. See the [current route snapshot](../docs/03-DESIGN/PAGES_AND_ROUTES.md#3-current-implementation-snapshot).

The home route `/` now renders Member 1's replacement landing page with its own
header and footer. The previous Member 4 landing page is retired. `/about`, `/how-it-works`,
`/terms`, `/privacy`, `/loading-demo`, and `/error-demo` use the shared public shell.
Terms and Privacy remain clearly labelled placeholders pending approved content.
Expand **Phase 1 demo session controls** below public content to select a fictional
account. Signed-in users get a **My workspace** header link. Internal links preserve
the in-memory session; refreshing still clears it. Project/proposal pages keep their
existing standalone layout. Approved translations are pending; the interface is English.

## Technology

### Delivery and revisions

Open `/orders/order_001` as Omar Nabil and choose Delivery & revisions to submit
fictional work. Switch to Nile Studio to request changes or accept the latest
delivery. Revised work is a new submission; completion updates the lists and
locks workspace writes. Awaiting-payment orders cannot start delivery here. No
real file, funding, escrow release, notification or deadline is created.

### Order workspace

Open an owned `/orders/:orderId`, e.g. `/orders/order_001` as Nile Studio or Omar
Nabil. Both project/service views include Requirements, Messages and Progress &
activity tabs. Clients can save versioned coordination notes; participants exchange
fictional messages and fixed sample attachment IDs. No real files/notifications,
payments, delivery actions, percentages or deadlines are created. Completed and
cancelled orders are read-only; all workspace data resets on refresh. Manual
browser/tab/focus/mobile acceptance remains deferred.

### Student and client order lists

Open `/student/orders` or `/client/orders` in the matching fictional account.
Search owned orders, combine status/source filters and sort by date or agreed
amount. Both project and service orders update live. Value summaries are agreed
order totals, not actual earnings/spending or escrow. Order cards open protected
summaries; full collaboration and manual browser acceptance are still pending.

### Simulated service ordering

From a public service page choose Configure demo order, or open
`/services/service_001/order` in Nile Studio's approved client demo session.
Choose a package/extras, review totals and confirm to create one service order
awaiting payment. `/orders/:orderId` shows saved terms only to its participants.
No payment, funding, notification or delivery start occurs. Refresh clears demo
orders; full checkout and collaboration remain future work.

### Student service management

Open `/student/services` or `/student/services/new` in a student demo session.
Define complete packages/extras, preview privately, save a draft and publish from
My services with approved student verification. Owned uncommitted listings can be
edited/removed; published listings can be paused. Linked service orders block
editing/removal to protect terms. Changes update public service views live but
remain memory-only and reset on refresh. Manual browser review is still pending.

### Services catalogue

Open `/services` for published fictional services, search, category/skill/price
filters, sorting and starting-package previews. The catalogue shares the public
layout and uses EGP only. Student publication and simulated client ordering are
now connected as described above. Profiles and payment processing remain future
work. Filters are local page state and reset on leaving/reload.
Catalogue cards now open `/services/:serviceId` for service description, provider
summary, read-only package comparison and optional-extra information. Unpublished
and missing services show recovery. No checkout action is available yet.

- React with JavaScript
- Vite
- Tailwind CSS v4
- React Router
- Lucide React
- React Hot Toast

Installed dependencies do not imply that their planned integrations are complete.

## Local Development

### Member 4 isolated previews

While the development server is running, open `/m4-pages-preview.html` to browse
Member 4's public shell, About, How It Works, policy placeholders,
and feedback-demo pages. The page picker defaults to About; the replacement
homepage is available at `/`. `/shared-ui-preview.html` contains the shared buttons/cards/badges,
forms, language-selector appearance, modal, tabs, pagination, table/statistics,
toasts, and loading/progress/empty/error examples. `/how-it-works-preview.html`
preserves the original section preview. All three entries are development previews
and are excluded from the normal application build. Preview actions use only
fictional local UI state; translations and approved policy content remain pending.

From this directory:

```bash
npm install
npm run dev
```

Available project scripts:

```bash
npm run dev
npm run build
npm run lint
npm test
npm run format
npm run preview
```

`npm run format` modifies files under `src`; review the resulting diff before committing it.

Run all shared UI, public-page, marketplace, session, and route regression tests:

```bash
npm test
```

## Phase 1 Boundaries

Phase 1 uses mock data and simulated frontend behavior. Do not represent authentication, identity verification, AI, payment, or escrow demonstrations as production functionality.

- Use EGP only for monetary values.
- Do not add public committee registration.
- Use fictional identities and safe placeholder assets.
- Do not add real payment credentials or identity documents.
- Keep backend, database, live integrations, and Capacitor packaging outside Phase 1 unless explicitly authorized.

## Documentation

Before implementing a feature, follow the repository [AI agent instructions](../AGENTS.md) and read the [documentation hub](../docs/README.md).

Key references:

- [SRS v1.1](../docs/01-PROJECT/SRS.md)
- [Pages and Routes](../docs/03-DESIGN/PAGES_AND_ROUTES.md)
- [Frontend Architecture](../docs/04-ARCHITECTURE/FRONTEND_ARCHITECTURE.md)
- [Coding Standards](../docs/05-DEVELOPMENT/CODING_STANDARDS.md)
- [Testing Strategy](../docs/05-DEVELOPMENT/TESTING_STRATEGY.md)

Do not mark a planned feature as implemented until its behavior has been inspected and verified.

## Freelancer discovery

For the final M2 integration scope, acceptance routes and pending browser/team checks, see [M2 marketplace integration](../docs/07-HANDOVER/M2_MARKETPLACE_INTEGRATION_2026-10-24.md). The production build now separates application and vendor chunks; no warning limit is increased.

The related `/recommendations` page lets visitors explicitly choose skills/category for explained, simulated project/service/provider matches. It uses live in-memory public listing data and offers local Helpful/Not relevant feedback. No real AI or profile inference is performed. See [AI Features](../docs/06-MODULES/AI_FEATURES.md).

Open `/freelancers` to browse fictional published-service providers. Search and filters apply to the same service; package starting prices are EGP, not hourly rates. Directory data follows service publish/pause changes in memory. Full profile links await Member 5 integration. Run `npm.cmd test`, `npm.cmd run lint` and `npm.cmd run build` from this directory; manual acceptance remains deferred. See `../docs/06-MODULES/FREELANCER_DISCOVERY.md`.
