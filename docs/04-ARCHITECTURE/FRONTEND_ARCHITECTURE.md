
---
title: Frontend Architecture
type: frontend-architecture
status: proposed
tags: [MIU, React, frontend]
---

# MIU Freelance Platform — Frontend Architecture

### Member 1 immediate feedback and resource reuse — 18 December 2026

Profile resources use a bounded, session-scoped in-memory cache in
`features/profiles/utils/profileCache.js`. Successful reads remain fresh for 30
seconds; pages render cached data synchronously, then refresh expired entries in
the background. Pending reads deduplicate; committed writes replace snapshots;
generation checks discard responses from a prior account/session. Owner data and
public data use separate keys. Cache contents and optimistic previews never enter
localStorage, sessionStorage or persistent service-worker caches.

`profilePreload.js` warms owner profile/portfolio resources after a confirmed
session and prefetches existing profile links on hover/focus. Cache lifecycle
changes run before session subscribers receive a new identity. Security mutations
still invalidate access before revalidation. Settings writes serialize and merge
individual patches against the last confirmed server version. UI updates use
`optimisticActions.js` with latest-intent guards, rollback and explicit retry;
profile previews are separate from confirmed data used by subsequent writes.
Authorization failures remove affected data instead of serving a successful cache
fallback. See [settings behavior](../06-MODULES/FREELANCER_SETTINGS.md).

### Remote account/profile sources — Task 2 completion, 18 December 2026

AuthProvider no longer imports localAuthStore, mock users, preview registration or
local profile/preference reconstruction. It uses one serverSession source; shared
pure validators live in auth/validation.js. Explicit demo sessions/Google creation
are unavailable. A removal-only helper deletes legacy account/profile browser keys
on mount without reading or migrating identities/credentials.

Member5's active route wrappers now mount RemoteProfilePage and load real owner or
published profiles through the backend. The text editor uses allowlisted fields,
server ownership and optimistic versions; empty/error/loading states have no local
fallback. Old standalone preview components and consuming modules are not silently
rewired to fake production records. Non-integrated settings report unavailable.
Recovery/security use securityApi with cookies, timeouts and safe errors; reset
secrets exist only in component memory after removing the email URL fragment.
See [Task 2 handover](../07-HANDOVER/MEMBER1_BACKEND_TASK2.md) for remaining boundaries.

### Server Login and session integration — 18 December 2026

Part 11 update: AuthProvider.register now composes the unchanged registration API
with server.login. Confirmed creation is followed by cookie-confirmed Login, then
RegisterPage opens `/profile`. If Login fails after creation, confirmation data
with `requiresSignIn` preserves the manual sign-in fallback without retrying account
creation. Passwords are used only during submission and never persisted.

Task 2 part 10 supersedes earlier local Login/session notes. `authApi.js` owns the
same-origin JSON Login/current-user/Logout transport and projects safe account
fields. `serverSession.js` owns the single session snapshot consumed by AuthProvider
through `useSyncExternalStore`. It serializes cookie-changing requests, invalidates
stale reads, confirms Login through current-user, and clears frontend access on
unconfirmed checks or Logout. Retry after failed Logout revokes the cookie before
restoration is allowed. No session token or password enters browser storage.

Mount, route changes and tab focus/visibility recheck the server session. Protected
routes show checking/error states; public routes stay accessible. Local account
management is available only to explicitly selected previews, which revoke any
server cookie before starting. Saved accounts cannot use demo recovery/password
changes. Their minimal identity may create an empty frontend profile shell; profile
edits and marketplace stores remain prototypes, not remote implementations.

### Email registration API — 18 December 2026

AuthProvider.register now delegates to feature-owned registrationApi.js, which
reuses frontend input validation, adds server-compatible bounds and sends only the
email registration allowlist to `/api/v1/auth/register`. It normalizes names/email,
preserves passwords, handles typed errors and never falls back to browser accounts.
Only server confirmation ID/email enter the returned success object. No new session
or profile is created and an existing demo session is not overwritten.

RegisterPage shows an accessible, focused confirmation on the existing route rather
than navigating to an authenticated profile. Local demo storage/account directories,
Google completion and profile stores retain their separate preview data.
API registration uses the backend's current Egypt list, so local demo country edits
do not alter it. Vite proxies same-origin `/api` calls to the development backend;
production requires an equivalent deployment proxy. No secrets enter the frontend.
Shared AuthForm accepts optional notice/maxLength props while preserving other flows.
Login/session/Logout are integrated by part 10 above; recovery is unavailable for
saved accounts until secure backend recovery exists.

### Student settings integration — 3 December 2026

Student owner settings live within the existing profile route and shell, selected
by `?settings=…`. Feature-local section drafts merge into versioned local browser
records; public edits/portfolio reuse existing storage. AuthProvider exposes a safe
current-owner contact selector and the existing account store's checked password
change. ThemeProvider additionally accepts Light/Dark/System without a second
theme implementation; explicit toggles leave System mode. Saved student appearance
and language preferences restore on sign-in through shared providers. Before
sign-in a fresh provider still defaults to light. See
[Freelancer Settings](../06-MODULES/FREELANCER_SETTINGS.md) for persistence and
frontend simulation boundaries; these supersede the earlier appearance-only notes.

### Local demo account store — 26 November 2026

AuthProvider now consumes `features/auth/localAuthStore.js`. It validates versioned
browser snapshots, reuses the memory auth engine's registration rules, derives
salted password verifiers through Web Crypto, and commits account mutations with
their audit records. Async auth callers await success before starting sessions or
navigating. Sessions stay in React state and are never persisted. The admin
directory and login use the same account source. Profile shells are reconstructed
from public account fields; edits/portfolios migrate to localStorage. Stale
concurrent account snapshots reject writes. No server or dependency added. This
supersedes memory-only account notes below; see [Authentication](../06-MODULES/AUTHENTICATION.md).

## 1. Goal

Build a maintainable, responsive React application that supports the Phase 1 mock workflows and can later connect to real backend APIs.

## 2. Selected Frontend Direction

The production build separates `node_modules` into a vendor chunk using the installed Vite/Rolldown `build.rolldownOptions.output.codeSplitting.groups` API. The application chunk stays separate for caching; this does not provide route-level lazy loading or reduce total initial JavaScript. See the [M2 integration report](../07-HANDOVER/M2_MARKETPLACE_INTEGRATION_2026-10-24.md).

- React with JavaScript
- Vite
- React Router
- Tailwind CSS v4
- Lucide React
- React Context where appropriate
- Feature-based organization
- Mock data for Phase 1

## 3. Recommended Directory Structure

```text
src/
├── app/
│   ├── App.jsx
│   ├── router.jsx
│   └── providers.jsx
├── assets/
├── components/
│   ├── ui/
│   ├── navigation/
│   └── feedback/
├── layouts/
│   ├── PublicLayout.jsx
│   ├── AuthLayout.jsx
│   ├── AppLayout.jsx
│   └── AdminLayout.jsx
├── features/
│   ├── public/
│   ├── auth/
│   ├── verification/
│   ├── projects/
│   ├── proposals/
│   ├── services/
│   ├── orders/
│   ├── dashboards/
│   ├── payments/
│   ├── governance/
│   ├── profiles/
│   ├── reviews/
│   ├── recommendations/
│   └── help/
├── contexts/
├── data/
│   ├── fixtures/
│   ├── scenarios/
│   └── contracts.js
├── hooks/
├── utils/
├── styles/
└── tests/
```

The exact structure may be adjusted to the existing repository after inspection.

## 4. Feature Ownership

| Module | Owner |
|---|---|
| Foundation, routing, authentication, verification | Member 1 |
| Projects, proposals, services, orders, skills matching | Member 2 |
| Dashboards, payments, escrow, governance | Member 3 |
| Public pages and shared visual components | Member 4 — Mina |
| Profiles, portfolio, reviews, help presentation | Member 5 |

Full responsibilities are recorded in the work distribution document.

## 5. Routing

Use React Router.

Routes should specify:
- Path
- Layout
- Allowed roles
- Page component
- Navigation visibility
- Optional title/metadata

Route access checks in Phase 1 simulate intended authorization.

Production permissions must be enforced by the backend.

## 6. State Management

### Language — 26 October 2026

`ThemeProvider` composes one `LanguageProvider` for the app and each standalone
preview. Language state uses `src/i18n/` dictionaries and stores only `en`/`ar` in
`miu.language`. The HTML initialization script sets document language/direction
before paint. Switching language preserves route/session/form/store instances;
it does not persist theme state or translate stored records. See
[Localization](../03-DESIGN/LOCALIZATION.md) for message ownership and review status.

### Appearance — 25 October 2026

`src/theme/ThemeProvider.jsx` wraps the router and existing authentication
provider in `App.jsx`. It owns a single React state value initialized to light;
navigation does not remount it. `ThemeToggle` consumes that context in public
and authentication headers. `StandaloneThemeControl` supplies one floating
control to standalone routes and the custom `/admin` dashboard. Preview entries
mount the same provider independently. Theme state uses no browser persistence,
and changes only the root `data-theme` attribute. Shared CSS tokens inherit into
dialogs, popovers and portals. Existing role/session/store ownership is unchanged.

See [Global theme handover](../07-HANDOVER/GLOBAL_THEME_2026-10-25.md).

The Phase 1 chatbot mounts once in `src/App.jsx`, beside `AppRouter` under the
existing `AuthProvider`. `features/chatbot/` owns its memory-only conversation,
reply model and scoped styles; it reuses the existing session contract and UI
components without adding a context or layout. Public canned guidance is available
to guests as explicitly requested on 3 November 2026. Guest/account boundaries clear
chatbot state before rendering; private account access remains guarded. A single
mascot uses feature-local FLIP transforms between the launcher and panel header.
The action disclosure reuses shared Dropdown. See [AI Features](../06-MODULES/AI_FEATURES.md).

### Local Component State
Use for:
- Form input
- Tabs
- Dialog state
- Local filters
- Temporary UI states

### Shared Context
Use for:
- Mock session
- Active role
- Shared notifications
- Marketplace mock records when multiple pages need them
- Administrative mock records where appropriate

Avoid unnecessary global state.

## 7. Mock Data

Organize fixtures by domain:
- Users
- Profiles
- Projects
- Proposals
- Services
- Orders
- Payments
- Reviews
- Committee cases
- Notifications

Use stable IDs.

Fixtures should reference each other consistently.

Examples:
- A proposal references an existing project and student.
- An order references participants and either a project or a service.
- A payment record references an existing order.

## 8. Shared Utilities

Useful utilities include:
- EGP formatter
- Date formatting
- Input validation
- Role permission helpers
- Status labels
- Mock-data reset helper

Use one EGP formatter throughout the application.

## 9. Component Organization

Generic UI components should remain independent of specific features.

Business behavior should live in feature modules.

Avoid copying common components into multiple feature folders.

## 10. Loading and Error Handling

### Branded application startup

`index.html` supplies the MIU startup screen before React loads, using the same
stylesheet as `PageLoadingScreen`. `public/app-startup.js` listens for the first
application commit (`miu:app-ready`), removes the screen immediately, clears its
timer/listeners, and removes the root's busy state. It handles module-load and
initial-render errors with a reload action; a slow-start recovery option appears
after 15 seconds without delaying successful startup. JavaScript-disabled users
receive a static explanation.

The existing eager routes remain eager. An application-level Suspense fallback
reuses `PageLoadingScreen` for genuine suspension; it does not fabricate loading
on synchronous navigation or change guards, authentication or business state.
The existing `/loading-demo` route includes an embedded appearance specimen.
See [startup loading handover](../07-HANDOVER/STARTUP_LOADING_2026-10-27.md).

### Branded application startup

`index.html` supplies the MIU startup screen before React loads, using the same
stylesheet as `PageLoadingScreen`. `public/app-startup.js` listens for the first
application commit (`miu:app-ready`), removes the screen immediately, clears its
timer/listeners, and removes the root's busy state. It handles module-load and
initial-render errors with a reload action; a slow-start recovery option appears
after 15 seconds without delaying successful startup. JavaScript-disabled users
receive a static explanation.

The existing eager routes remain eager. An application-level Suspense fallback
reuses `PageLoadingScreen` for genuine suspension; it does not fabricate loading
on synchronous navigation or change guards, authentication or business state.
The existing `/loading-demo` route includes an embedded appearance specimen.
See [startup loading handover](../07-HANDOVER/STARTUP_LOADING_2026-10-27.md).

Every important screen should consider:
- Loading
- Empty results
- Validation failure
- Missing record
- Unauthorized access
- Recoverable error
- Success confirmation

## 11. Responsiveness

Build for:
- Desktop
- Tablet
- Mobile web

Test essential forms, marketplace cards, tables, and dashboard navigation at agreed breakpoints.

## 12. Accessibility

Core interactions should support:
- Semantic elements
- Keyboard navigation
- Visible focus
- Labels and descriptions
- Accessible dialogs
- Text alternatives
- Understandable errors

## 13. API Readiness

Frontend modules should not depend directly on storage implementation details.

Later backend integration should replace mock data access without requiring complete UI rewrites.

Avoid creating a complicated fake backend merely to simulate Phase 1 workflows.

## 14. Integration Rules

- Coordinate changes to shared data contracts.
- Avoid editing another member's feature without discussion.
- Keep pull requests focused.
- Do not merge broken routes.
- Test complete journeys after module integration.

## Related Documents

- [System Architecture](SYSTEM_ARCHITECTURE.md)
- [Pages and Routes](../03-DESIGN/PAGES_AND_ROUTES.md)
- [Coding Standards](../05-DEVELOPMENT/CODING_STANDARDS.md)
- [Work Distribution](../05-DEVELOPMENT/PHASE1_WORK_DISTRIBUTION.md)


## Shared application navigation - 5 November 2026

Authenticated application routes share a top/side navigation shell. The account menu owns the placement, theme and language controls; narrow screens use a Modal drawer. Route metadata determines permitted links; only navigation placement persists in localStorage. Dashboard sections remain contextual navigation. See [implementation and verification limitations](../07-HANDOVER/NAVIGATION_LAYOUT_2026-11-05.md).
