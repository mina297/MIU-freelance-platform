# Member 1 — Phase 2 Task 5 integration and upload repair

18 December 2026. Scope follows item 5 in the [Phase 2 distribution](../05-DEVELOPMENT/PHASE2_WORK_DISTRIBUTION.md): student/client editing, portfolio uploads, preferences, visibility and the public-field function supplied to Member 5. Requirements reviewed: FR-S03, FR-C03, FR-C06, FR-S16, FR-C17, FR-X01–FR-X03, NFR-02, NFR-03 and NFR-18. This does not mark those complete SRS requirements or all Member 1 tasks finished.

## Immediate actions and preloading — latest follow-up

The user requested immediate visual actions with rollback/error/retry and faster
page entry, while explicitly preserving the original design. Supported settings
switches, preferences/contact saves, profile text previews and portfolio
save/delete now update immediately. Writes remain authoritative: failures restore
confirmed state, retain editable drafts where appropriate and expose retry in
existing feedback areas. Rapid switch requests serialize and patch fields;
latest-intent guards prevent stale failures from undoing newer choices. Profile
previews are separate from confirmed data used by subsequent writes. No automatic
mutation retries, optimistic authentication, password/verification claims or
financial transitions were introduced.

Confirmed sign-in preloads own profile and student portfolio in parallel. Existing
profile links prefetch on hover/focus. A 30-second, at-most-50-entry memory cache
deduplicates reads and serves prepared page/editor/settings content synchronously;
expired data refreshes behind the existing content. Temporary refresh failures
retain the page/form and show Retry; denied/missing responses remove affected
content. Cache generations and separate owner/public keys prevent stale responses
or account switches from exposing another account's private data. Sign-out,
security revalidation and session-check failures clear private snapshots/previews.
Nothing is persisted to browser storage. First-ever visits/full reloads still
need network/session checks; unrelated members' routes were not preloaded.

Validation: 55 focused frontend tests passed across cache, optimistic races,
rollback/retry, identity lifecycle, original settings layout, profile/portfolio,
registration/session, and English/Arabic route rendering. The final editor-refresh
adjustment was retested with 12 relevant checks passing. Lint and production build
passed (existing chunk-size advisory remains). The broad run recorded 453/457:
two new auth/registration fixtures expected no post-login prefetch; those fixtures
were updated to assert the exact cookie-only GET and passed in focused reruns.
The other two failures remain the unchanged footer/Google-button copy assertions
documented below. A green full-suite rerun is not claimed. Browser interactions
under real throttling/offline mode and real-account persistence remain unverified;
no real account data was written during these checks. No CSS or page layout changed.

## Frontend restoration — latest user instruction

The simplified replacement settings component was removed at the user's request.
The original `SettingsWorkspace` renders all eight existing sections, original
cards, completion widget, fields, icons, dialogs and section navigation. Client
settings again open the original standalone editor; the added client settings
navigation was removed. No CSS files were changed. Future fixes must preserve
existing page design and content unless the user explicitly requests a change.

Remote persistence now runs behind those original controls. Private contact and
identity details, full workspace preferences and visibility flags are stored in
validated `Profile.data.settings.account|preferences|privacy`; login email remains
account controlled. Public responses omit private settings and honor rate,
availability and contact-link visibility. Account photos and background session
checks retain the upload fix. Notifications, payment operations and account
deletion are not activated by restoring their existing interface controls; remote
attempts receive unavailable feedback. Existing preview disclosures remain.

Restoration checks: 33 focused frontend and 27 backend tests passed, including all
eight original settings panels/cards and remote settings privacy. Lint and the
production build passed. Browser visual acceptance remains
unverified. The implementation details below describe the original Task 5 repair;
this restoration supersedes references to simplified settings/client navigation.

## Changes

- Returning from the native file chooser fires focus/visibility events. Session restoration previously changed every protected route to `loading`, unmounting forms and losing selected files. A previously ready session now stays mounted while its server check runs. Initial hydration, sign-in, sign-out and security changes still block access; denied sessions expire and failed checks still fail closed with retry feedback.
- Student and client profile pages/editors now use the existing backend for real account UUIDs. Live routes never substitute legacy fixture profiles. Public reads go directly to the public endpoint, avoiding the previous serial own-profile request. Private profiles use the cookie-only owner endpoint.
- Student settings use remote account/professional editing, security, publication and language/appearance preferences. Client settings expose the same applicable destinations. Remote settings never report browser-only mock saves as server success. Notifications, payments and account deletion remain outside this Task 5 implementation.
- Names save to the authenticated User record. Profile writes return the committed profile/version, avoiding a blocking follow-up GET and keeping later writes version checked. Server validation rejects identity/role forgery. Preferences stay out of public profile responses and Member 5's existing allowlisted `getPublicStudentSummary`.
- Account photos upload actual PNG/JPEG/WebP bytes to the configured private bucket, with a 2,000,000-byte limit. Replacement/removal retires old file records with an audit transaction. Owner and publication checks protect image reads; inactive owners' images disappear. The profile header, editor and navigation avatar use server image URLs.
- Portfolio operations retain local busy/error feedback without blocking navigation. After metadata succeeds but its image fails, retry targets the existing item and retains the selected file. Storage/HTTP failures no longer masquerade as an empty public portfolio. Retired object cleanup does not hold up successful responses.

## API and persistence

| Endpoint | Behavior |
| --- | --- |
| `GET /api/v1/users/me/profile` | Private owner profile, version and visibility. |
| `POST /api/v1/users/me/profile` | Existing versioned update plus optional `identity: { firstName, lastName }`; returns `{ ok, profile }`. |
| `PUT /api/v1/users/me/profile/image` | Student/client owner upload; raw allowed image bytes. |
| `DELETE /api/v1/users/me/profile/image` | Owner photo removal. |
| `GET /api/v1/profiles/:id/image` | Owner or published active account image; `no-store`, safe MIME headers, no storage keys. |

Preferences use `Profile.data.preferences = { language: "en" | "ar", appearance: "light" | "dark" | "system" }`. Photo metadata uses the existing `PrivateFile` model with purpose `PROFILE_PHOTO`; bytes remain in private object storage. No schema migration or generated client change is needed. Existing portfolio endpoints and M5's prepared summary interface are preserved; M5 still owns exposing its summary endpoint and M2 owns ratings.

## Verification and limits

- Backend `npm.cmd test`: 327 tests passed, including photo ownership/publication, student/client uploads, replacement/removal, suspension, invalid input, missing storage and audit rollback; profile names, private preferences and stale versions.
- Focused frontend regression checks passed for session preservation/expiry, profile API mapping, portfolio errors and account/profile routes. Final checks are recorded below after completion.
- Runtime backend was restarted on port 3099 with Node watch. Read-only checks returned health 200, unauthenticated photo upload 401, and configured private storage bucket metadata 200. No real account/profile/image records were changed during verification.
- The in-app browser correctly redirected an unauthenticated `/profile` visit to Login. Signed-in upload, responsive layout, keyboard and screen-reader acceptance remain unverified. No credentials were requested or copied from the user's existing browser.
- `.env.test` is absent, so isolated real PostgreSQL integration tests were not run for this change. Unit/HTTP tests use test adapters; they are not evidence of a real-user upload or restart persistence journey.
- Shared infrastructure remains asynchronous: initial protected access waits for a session check, and initial profile content waits for its data. Existing pages/forms stay usable during subsequent session checks; saves only report success after server confirmation. Request deadlines and retry/error states bound failures.

### Final automated results

Frontend lint and production build passed (the existing large-chunk advisory
remains). The final full run recorded 440/442 passing tests. The two failures are
unchanged copy assertions: `publicShell.test.js` expects “Community Guidelines”
while the footer renders “Safety & Trust”; `routeRendering.test.js` forbids the
existing “Sign up with Google” button. Neither assertion nor its product code was
changed here. After the final additional request/photo regression checks, the
focused session/profile/portfolio run passed 24/24; profile/order route checks
passed 6/6; backend profile/portfolio/public-summary checks passed 27/27. The
earlier full backend run passed 327/327. These are separate runs, not additive
suite totals. Signed-in browser and real PostgreSQL limitations above still apply.
