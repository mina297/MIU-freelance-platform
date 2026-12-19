---
title: Pages and Routes
type: navigation-specification
status: proposed-route-map
tags: [MIU, pages, routing]
---

# MIU Freelance Platform — Pages and Routes

19 December: client-only `/payments/:orderId/checkout` opens Stripe test checkout
from the payable order's action in `/payments` or `/payments/:orderId`. Existing
legacy checkout redirects remain. See [Stripe checkout](../06-MODULES/STRIPE_CHECKOUT.md).

Latest user direction, 18 December: the original full Profile Settings interface
and its eight existing student sections are restored. Client Profile settings
again opens `/profile/edit`; the newly added client settings menu was removed.
Existing page design, controls and content must be preserved unless the user
explicitly requests a visual change. Remote persistence and upload repairs stay
behind the original components. No CSS files changed. This supersedes the
additional client query-menu navigation described in the earlier update below.

### Task 5 profile integration — 18 December 2026

Student profiles retain their existing header/cards/tabs with remote data. Client
profiles now load remote data as well. Both owners can use
`/profile?settings=account|professional|privacy|preferences|security`; student
settings reuse the application sidebar, and client settings expose those existing
query destinations in the profile workspace. Account photos persist remotely.
Only the initial data/session check shows loading; subsequent successful session
checks keep the active page/form mounted. See [Task 5](../07-HANDOVER/MEMBER1_BACKEND_TASK5.md).
This supersedes the unavailable-preferences statement in the earlier update below.

### Remote account/profile integration — 18 December 2026

Active `/profile`, `/profile/edit`, `/students/:studentId` and `/clients/:clientId`
now load backend profiles, without fixture/local-storage fallback. Own editing uses
server ownership/version checks. Profiles start private and empty; publication is
an explicit owner choice. Unknown/unpublished profile IDs are unavailable instead
of showing sample identities. `/profile?settings=security` exposes current-password
change and all-session sign-out. Account/professional/privacy settings open the
remote editor; other former demo settings report unavailable until integrated.

Forgot password stays on its route and displays generic acceptance. Reset password
requires the email URL-fragment token, removes it from the URL, and asks only for
new password/confirmation. Without a valid token it links to a new request. Success
requires signing in with the new password; there is no email-only reset bypass.
Google preview signup is disabled; legacy `method=google` opens the real email form.
This supersedes earlier routed profile fixture/settings and mock-recovery notes.

### Email registration confirmation — 18 December 2026

Part 11 update, requested by the user: confirmed email sign-up now automatically
signs in, confirms the cookie session and opens `/profile` for Student and Client.
The confirmation and manual Sign in link below are now only the fallback when the
account was saved but automatic sign-in could not finish. No new route is added.

`/register?role=student` and `/register?role=client` now save through the Express
Register API and show a confirmation on the same route. Email registration does
not open `/profile` or start a session. The confirmation offers Sign in and Home.
Login now authenticates through Express and confirms the cookie with `/users/me`.
Student/client accounts open `/profile`; staff use an authorized return destination
or role workspace. Refresh restores the server session. Protected pages wait for
checks and fail closed with Retry on errors; public pages remain available.
Logout revokes the backend session before reporting confirmed completion.
Forgot/reset-password do not change saved accounts and report unavailable.
No new route is introduced;
existing public/protected route restrictions remain unchanged. Google preview
completion retains its explicitly local session/profile behavior. This supersedes
earlier notes that every registration automatically opens the participant profile.

### Integrated freelancer settings — 3 December 2026

The student owner's Profile settings button now opens `?settings=account` inside
the existing profile workspace. Its eight section IDs are `account`, `professional`,
`security`, `notifications`, `privacy`, `payments`, `preferences`, `management`.
Back to Profile removes that query and restores the profile tabs and normal
workspace destinations. While settings are open, the existing application sidebar
or top navigation (and mobile drawer) shows all eight settings destinations instead
of the usual workspace links. There is no duplicate horizontal settings strip or
visible sidebar scrollbar. Placement, styling and account utilities are retained.
Notifications expands an inline list of its five group headings on hover (or by
tapping its label). Each heading uses `?settings=notifications` plus a stable
`#notification-projects|notification-messages|notification-orders|notification-other|notification-channels`
anchor to scroll/focus that group. The list opens beneath Notifications without
an adjacent arrow and uses the same structure inside the mobile drawer.
The same behavior applies to the other multi-heading settings sections through
the shared `settingsSectionHeadings` registry. Single-heading Account Information
and Privacy & Visibility retain plain navigation links. Each registered target is
unique and receives focus after the corresponding section opens.
Public preview and foreign profiles cannot expose
settings. Unknown section IDs select Account Information. `/profile/edit` and the
client workflow remain available as before. This supersedes the student settings
button's editor destination below; see [Freelancer Settings](../06-MODULES/FREELANCER_SETTINGS.md).

### Owner profile workspace — 26 November 2026

`/profile` is an active Student/Client route that opens the current account's
profile. Student/client sign-in and registration land here. The navbar avatar
links here directly; duplicate Profile links are removed from More navigation.
Account utilities remain accessible through the adjacent account-menu control.
The Profile settings action opens `/profile/edit`; saving/canceling returns to
`/profile`. View public profile opens `/students/:studentId?view=public` or
`/clients/:clientId?view=public`, suppressing owner controls while retaining the
existing public fields. The preview parameter grants no editing permission.

The student profile follows the supplied student design reference. The client
profile retains its current design with the two owner actions. Student profile
tabs add Skills, Experience and Education; About, Portfolio, Reviews and
Completed Jobs remain available. Missing qualifications/history show empty
states. Existing `/profile/setup` routes remain student-only and are not the
automatic registration destination. This supersedes earlier landing/profile
navigation descriptions below.

### Client dashboard navigation — 26 November 2026

The client dashboard now uses the main application navbar without an internal
sidebar or account/breadcrumb bar. More navigation includes My Jobs, Applicants,
Active Jobs, Completed Jobs, Profile and Settings. These retain
`/client/dashboard?section=jobs|applicants|active|completed|profile|settings`;
Overview retains `/client/dashboard`. The mobile drawer includes the same links,
and the client role guard remains unchanged. See
[Client Dashboard](../06-MODULES/CLIENT_DASHBOARD.md).

### Student dashboard navigation — 26 November 2026

The student dashboard's internal sidebar and account/breadcrumb bar are removed.
Its application navbar retains the existing main destinations and adds My
Applications, Active Jobs, Completed Jobs, Profile and Settings under More
navigation (also included in the mobile drawer). These remain sections of
`/student/dashboard?section=applications|active|completed|profile|settings`;
Overview uses `/student/dashboard`. Existing student role guards still apply.
See [Student Dashboard](../06-MODULES/STUDENT_DASHBOARD.md).

### Local sign-in destinations — 26 November 2026

Valid local demo login now opens `/student/dashboard`, `/client/dashboard`,
`/admin`, or the account's matching `/committee/verification|marketplace|finance|support|ai-quality`
destination. This supersedes homepage-on-login notes below; registration still
opens student setup or the client homepage. No new routes were introduced.
Accounts/profile edits survive refresh, while sessions require sign-in again.
Admin Users/Committees sections consume saved registrations and committee
provisioning; committee links open `/login` without switching identities.
See [Authentication](../06-MODULES/AUTHENTICATION.md#local-account-persistence--26-november-2026).

### Profile setup entry — 24 November 2026

The first Next action now opens `/profile/setup/work`, a student-only onboarding
route hidden from navigation. It requires a valid start choice and shows the
Type of work category screen. Back returns to `/profile/setup`; Next opens
`/profile/edit` after a listed category is selected. This supersedes the direct
start-to-editor transition below. Category/scroll state shares the in-memory
setup draft; refresh still clears the session.

`/profile/setup` is an active-student-only onboarding route, hidden from
global navigation. Successful student email or fictional Google-preview sign-up
opens it; client sign-up and sign-in open `/`. Clients cannot access this setup
route directly. A dedicated shell shows MIU branding, Admission-inspired progress, and
Upwork-inspired method cards. Manual selection enables Next to `/profile/edit`;
the existing save action opens the current user's student/client public profile.
Resume selection reveals a local-only picker/drop zone (PDF/DOC/DOCX, max 5MB);
valid selection enables Next to the same manual profile editor. No extraction or
upload occurs. LinkedIn selection offers the same flow for a profile saved as PDF
only, with instructions and the same 5MB limit; it does not connect to LinkedIn.
Both file methods use the existing bottom sheet on narrow screens. Do this
later returns to `/`. Progress describes these destinations; it does not add
separate skills/experience routes. See the latest
[Authentication update](../06-MODULES/AUTHENTICATION.md) for new-account profile
creation and persistence boundaries (FR-S03, FR-C03). This supersedes earlier
post-registration homepage redirects below.

Sign out from the public header or workspace account menu returns to `/` and replaces the current history entry.

Google registration preview — 19 November 2026: `/register?role=student&method=google` and `/register?role=client&method=google` are completion states on the existing public registration route. The Google sign-up button opens the relevant state; Use email instead returns to its role's ordinary form. Invalid/privileged role queries still show only public role selection. Successful mock completion starts a memory-only session and opens `/`. No Google OAuth or new route is introduced. See [Authentication](../06-MODULES/AUTHENTICATION.md).

24 October 2026 client dashboard integration: `/client/dashboard` renders the
existing `ClientDashboard` in the shared app content outlet, preserving the
navbar, layout and client-only route guard. Refresh clears the in-memory mock
session and requires signing in again.

## Purpose

Map the 29 SRS prototype entries to proposed frontend routes.

**Important:** Prototype IDs are established in SRS v1.1. Route paths are proposed engineering conventions and may be adjusted before implementation.

## 1. SRS Prototype Mapping

| ID   | Page                            | Proposed Route(s)                                            | Access                       |
| ---- | ------------------------------- | ------------------------------------------------------------ | ---------------------------- |
| P-01 | Landing                         | `/`                                                          | Public                       |
| P-02 | Registration and Role Selection | `/register`, `/register/role`                                | Public                       |
| P-03 | Login                           | `/login`                                                     | Public                       |
| P-04 | Forgot and Reset Password       | `/forgot-password`, `/reset-password`                        | Public                       |
| P-05 | Identity Verification           | `/verify`, `/verify/pending`                                 | Student/Client               |
| P-06 | Projects Catalogue              | `/projects`                                                  | Public                       |
| P-07 | Project Details                 | `/projects/:projectId`                                       | Public                       |
| P-08 | Submit/Edit Proposal            | `/projects/:projectId/propose`, `/student/proposals`         | Student                      |
| P-09 | Services Catalogue              | `/services`                                                  | Public                       |
| P-10 | Service Details and Packages    | `/services/:serviceId`                                       | Public                       |
| P-11 | Student Dashboard               | `/student/dashboard`                                         | Student                      |
| P-12 | Student Profile and Portfolio   | `/students/:studentId`, `/profile/edit`                      | Student/Public view          |
| P-13 | Service Editor                  | `/student/services/new`, `/student/services/:serviceId/edit` | Student                      |
| P-14 | Student Proposals and Orders    | `/student/proposals`, `/student/orders`                      | Student                      |
| P-15 | Client Dashboard                | `/client/dashboard`                                          | Client                       |
| P-16 | Post/Edit Project               | `/client/projects/new`, `/client/projects/:projectId/edit`   | Client                       |
| P-17 | Proposal Comparison             | `/client/projects/:projectId/proposals`                      | Client                       |
| P-18 | Checkout and Escrow             | `/payments`, `/payments/:orderId`                           | Client/Authorized order user |
| P-19 | Order Workspace                 | `/orders/:orderId`                                           | Authorized participants      |
| P-20 | Messages, Chatbot, Translation  | `/messages`, global assistant                                | Public assistant guidance; private messages require registration |
| P-21 | Support and Dispute Form        | `/support/contact`, `/disputes/new`                          | Registered user              |
| P-22 | Super Admin Dashboard           | `/admin`                                                     | Super Admin                  |
| P-23 | Committee Accounts              | `/admin/committee-accounts`                                  | Super Admin                  |
| P-24 | Verification Committee          | `/committee/verification`                                    | Verification                 |
| P-25 | Marketplace Operations          | `/committee/marketplace`                                     | Marketplace Ops              |
| P-26 | Finance Committee               | `/committee/finance`                                         | Finance                      |
| P-27 | Support and Disputes            | `/committee/support`                                         | Support                      |
| P-28 | AI and Quality                  | `/committee/ai-quality`                                      | AI & Quality                 |
| P-29 | Notifications and Settings      | `/notifications`, `/settings`                                | Registered user              |

## 2. Supporting Routes

Additional proposed routes may include:

| Route                  | Purpose                              |
| ---------------------- | ------------------------------------ |
| `/about`               | Project introduction                 |
| `/how-it-works`        | Marketplace explanation              |
| `/help`                | Help Center                          |
| `/help/:articleSlug`   | Help article                         |
| `/terms`               | Terms                                |
| `/privacy`             | Privacy                              |
| `/freelancers`         | Freelancer discovery                 |
| `/recommendations`     | AI-assisted suggestions              |
| `/student/services`    | Manage service listings              |
| `/client/projects`     | Manage client projects               |
| `/client/orders`       | Client order history                 |
| `/wallet/transactions` | Transaction history                  |
| `/admin/roles`         | Administrative permission management |
| `/admin?section=registration` | Super Admin management of the sign-up country list |
| `/access-denied`       | Authorization error                  |
| `/session-expired`     | Session recovery                     |
| `*`                    | Not-found route                      |

These supporting routes extend the SRS prototype inventory without changing its numbering.

## 3. Current Implementation Snapshot

**Public assistant (3 November 2026, explicit team direction):** the global
assistant is available to guests before login/registration, with canned platform
introductions and links to public discovery pages. This change applies only to
the help widget; `/messages` and all account/marketplace guards retain their
existing access rules. See [AI Features](../06-MODULES/AI_FEATURES.md).

**Order delivery (24 October 2026):** the existing `/orders/:orderId` workspace
now includes Delivery & revisions. Eligible assigned students submit/resubmit;
the owning client requests revisions or confirms acceptance/completion. Latest
submission checks and active-role/verification/status checks protect actions.
Lists and timeline update live. No new route, funding action, deadline or financial
settlement is introduced. Awaiting-payment orders cannot submit delivery here.

**Order workspace (24 October 2026):** `/orders/:orderId` preserves both source
summaries and now includes participant-only Requirements, Messages and Progress &
activity tabs. Client notes are versioned, conversation attachments are fictional
allowlisted metadata, and the log records real demo actions only. No new route,
payment, status mutation, delivery submission or milestone workflow is introduced.

**Order lists (24 October 2026):** `/client/orders` and `/student/orders` now
render owned-only live project/service order lists, with search/status/source
filters, deterministic sorting, non-financial EGP value summaries and recovery
states. Role guards and participant-only detail access remain. Summary pages link
back to the role-specific list. Full order collaboration is not implemented yet.

**Service ordering (24 October 2026):** `/services/:serviceId/order` is an active
client-only standalone configurator, hidden from generic navigation and linked
from public service details. It validates package/extras, quotes EGP/delivery,
confirms current terms and creates one awaiting-payment demo order per request.
`/orders/:orderId` now supports participant-only service summaries as well as the
existing project handoff. No payment/escrow or full workspace is implemented here.

**Student service management (24 October 2026):** student-only standalone routes
`/student/services`, `/student/services/new`, `/student/services/:serviceId/edit`
cover owned listings, validated private previews, complete drafts, package/extra
editing, verified publishing, pausing and uncommitted removal. Dynamic/new routes
are hidden from generic navigation. Public discovery/details observe serviceStore;
private/unpublished content remains hidden. Ordering/checkout are later work.

**Service details (24 October 2026):** public `/services/:serviceId` now provides
P-10 description/provider summary, read-only package comparison, extras information
and unavailable/loading/error states. Catalogue links open real service IDs; the
dynamic route is hidden from global navigation. Shared public layout and session
are preserved. Package selection, profile links and checkout are not implemented.

**Service discovery (24 October 2026):** `/services` renders the public catalogue
(P-09), with published-only search/category/skill/starting-price filters, sorting,
package scope disclosures and empty/loading/error presentations. It retains the
shared public shell. Service details are connected as described above; profiles
and ordering remain future work.

**Student proposal management:** `/student/proposals` now renders an owned-only
student list with search/status filters and accepted demo-order links (P-14).
`/student/proposals/:proposalId/edit` provides P-08 editing for eligible offers.
The list offers confirmed withdrawal. Submitted/shortlisted offers require an open,
uncommitted project; edits also require approved demo verification. Missing,
other-owner and non-editable records have recovery/read-only states. Saved updates
are shared with client review and reset on refresh. Browser acceptance remains pending.

**Homepage navigation update (24 October 2026):** LandingHeader groups discovery under Hire Talent (landing student previews, `/services`, client registration) and Find Work (`/projects`, student registration, How it works). It is used by the homepage and authentication screens; other public pages retain the shared PublicHeader. The landing Hire/Work toggle selects local prototype discovery mode; it does not assign an account role or change access permissions. No new route is introduced.

Task 01 (22 October 2026) adds React Router through `frontend/src/App.jsx`, with one route registry at `frontend/src/app/routeConfig.js` and one in-memory session provider.

**Client proposal review:** `/client/projects/:projectId/proposals` now renders a
client-only, ownership-checked marketplace review screen, linked from My projects.
P-17 currently covers incoming offers, search/status filters, sorting, comparison
of two or three proposals, and simulated shortlist toggles. Closed/selected/cancelled
project reviews are read-only. Confirmed accept/reject is available for submitted
or shortlisted offers on open projects. Acceptance selects the project and links
one demo order awaiting payment. `/orders/:orderId` renders a project-only summary
for its client and selected student; service-order/full-workspace views and profile
navigation remain pending. Missing and other-client records show a generic recovery
state without proposal details. State changes reset to fixtures on refresh.

**24 October 2026 project creation:** P-16 creation is available at
`/client/projects/new`, using a standalone marketplace shell and the active-client
guard. Post a project in the catalogue opens the form; visitors use the existing
login return flow. Valid briefs can be previewed, edited before publication, and
published to the in-memory demo catalogue. Publish requires an approved client
demo session; the MIU/external-client distinction is pending. Editing previously
published projects at `/client/projects/:projectId/edit` is available for owned
open projects. Owned private drafts can be resumed there too. `/client/projects`
lists the current client's projects and drafts, with empty and unavailable states.
Incomplete drafts can be saved without appearing publicly; all saved changes reset
on refresh. Selected, closed and cancelled project edits remain unavailable.
My projects offers confirmed Close (open projects) and Cancel (open/closed
projects) actions. Any linked project order or accepted proposal blocks both.
Closed/cancelled details remain directly accessible but cannot receive proposals
or appear in open discovery. No additional routes are introduced.

**24 October 2026 public integration:** `/` renders Member 1's replacement
LandingPage with LandingHeader and its page-owned footer. The retired Member 4
homepage is removed. Other public pages retain the shared PublicLayout.
`/about`, `/how-it-works`, `/terms`, `/privacy`,
`/loading-demo`, and `/error-demo` are registered public pages. The existing
HowItWorksSection remains on the full guide page; the homepage uses Member 1's timeline.
Terms and Privacy still explicitly show unapproved-content placeholders.
Only implemented destinations are passed to the public navigation and landing
actions; service/profile detail actions remain unavailable. Public route changes
update the title, scroll position, and focusable main landmark. Signed-in active
accounts see a role-specific My workspace link. The shared in-memory AuthProvider
is preserved across navigation; demo session controls remain in a collapsed panel
below public content. Project catalogue/details and proposal routes keep their
standalone shells to avoid nested landmarks. Authentication/admin layouts and role
guards remain unchanged. Language integration awaits the approved text offered by
the team; English remains the current interface.

Proposal submission update: the student-only `/projects/:projectId/propose` form
now validates and stores a simulated proposal in memory for approved students.
It displays confirmation and prevents duplicate records within the current preview.
Refreshing clears submitted preview records. Optional attachments use allowlisted
fictional metadata only; no real file is read, uploaded, downloaded, or stored.

Proposal entry increment: `/projects/:projectId/propose` is a student-only route,
hidden from global navigation. Open project details link to it. The entry page
handles missing/closed projects and explains verification requirements. Submission
rechecks verification, project status, and required form values.

Task 01 (22 October 2026) adds React Router through `frontend/src/App.jsx`, with one route registry at `frontend/src/app/routeConfig.js` and one in-memory session provider.

- Public website: `/`, `/about`, `/how-it-works`, `/terms`, `/privacy`.
- Public feedback demos: `/loading-demo`, `/error-demo` (not global-navigation entries).
- Public service catalogue: `/services` (details and ordering remain later work).
- Public marketplace previews: `/projects` renders the Projects Catalogue (P-06), and `/projects/:projectId` renders Project Details (P-07).
- Mock authentication forms: `/login`, `/register`, `/register/role`, `/forgot-password`, `/reset-password` (Task 02).
- The compact sign-in header and the Student and Client sign-up forms offer account-type options. The initial registration role picker displays the home logo. Sign-in URLs with a role preselect the Create an account link. Sign-up options use the existing `/register?role=…` URLs.
- Student/client placeholders: `/verify`, `/verify/pending`.
- Role-specific dashboard placeholders: `/student/dashboard`, `/client/dashboard`, `/admin`, and the five committee root routes listed above.
- Registered-user placeholder: `/notifications`.
- Routing feedback: `/access-denied`, `/session-expired`, and a catch-all not-found page.

Routing, role checks, layouts, demo sessions, mock authentication, public website
pages/feedback demos, the projects catalogue/details, and simulated proposal
submission are implemented. Terms/Privacy content remains explicitly pending.
Other registered feature pages remain labelled placeholders, including dashboards,
identity verification and services. Remaining proposed routes show the catch-all page.

Visitors attempting protected routes go to `/login`; authenticated users with the wrong role go to `/access-denied`; explicitly expired sessions go to `/session-expired`. Guards retain the requested URL in router location state (`from`). After login, Task 02 returns to that URL only when it is an internal registered route allowed for the user, excluding authentication and routing-feedback pages. Other destinations fall back to the role dashboard. Registration opens login after creating the in-memory account. All recovery messages explicitly describe simulated behavior without secure tokens or email delivery.

`PublicWebsite` adapts the shared PublicLayout to the router, available destinations,
and mock session. `AppLayout`, `AuthLayout` and `AdminLayout` retain their existing
roles. `/projects` and `/projects/:projectId` use their existing full-width marketplace
shells through a standalone outlet. Verification gating remains action-specific;
automatic expiry timing is deferred. No production authorization is claimed.

**23 October 2026 integration:** A React Projects Catalogue preview (P-06) now renders
at the public `/projects` route through `frontend/src/app/router.jsx`. It shows fictional open projects with working text,
category, budget, skill, and sort controls, plus active filters, temporary
saved-item state, a responsive marketplace layout, and an empty state. Catalogue
cards navigate to the public `/projects/:projectId` Project Details preview,
including a missing-record state and navigation back to `/projects`. Rendered-route
tests guard both marketplace routes. Proposal submission uses the student-only route
described above; its safe mock attachment selection is implemented, while
visual/browser verification remains tracked in the Projects and Proposals module.

## 4. Layout Groups

**Super Admin preview:** `/admin` now renders the Platform Control Center under
the existing Super Admin guard. Sections use query parameters and the existing
mock-session controls provide access. All five committee links switch explicitly
to their corresponding demo session; committee workflows remain placeholders.
See [Super Admin Dashboard](../06-MODULES/SUPER_ADMIN_DASHBOARD.md).

**Public/authentication shell update:** Authentication pages use the new LandingHeader without developer route lists or session controls. Public pages retain collapsed demo session controls for integration testing. `/register` starts at Student/Client cards, then opens the corresponding query-selected form. A valid simulated forgot-password request opens `/reset-password`.

**23 October 2026 landing page:** `/` renders the “MIU Freelance desktop” Figma frame (`8:2656`) through `features/public/LandingPage.jsx`. The existing public header, session/logout behavior and authentication flows are preserved; only the home main-content container becomes full width. Hero search/category controls filter the three fictional featured examples locally, with a clear-filters recovery state. Find Work and Browse all jobs open `/projects`; Post a Job opens client registration because project posting is not implemented. Job/profile buttons open labeled native demo dialogs, not new record routes. Footer section links work in-page; Help, Contact and policy buttons explain the current prototype limits. Services remains discoverable through the existing header and footer. No protected action, shared marketplace record or access policy changes.

The 23 October delivery notes below describe the original isolated component
handover. Their pending route-registration statements are superseded by section 3's
24 October integration; remaining translation, policy-content and manual acceptance
dependencies still apply.

**23 October 2026 — Member 4 landing/discovery:** `LandingPage.jsx` now provides
public page content for `PublicLayout`, including hero/search, project and service
discovery, minimal fictional student examples, and explicitly planned benefits.
It is not mounted in `App.jsx`; `/` remains the catalogue preview and is not a
completed routed landing page. Member 1 must connect approved available
destinations. The How It Works section remains a supplied integration slot;
its completed branch is not recreated here. Profile enrichment depends on
Member 5. See [the landing contract](UI_COMPONENTS.md#member-4--landing-page-and-discovery)
for the data, callback, state, and Figma adaptation details.

**23 October 2026 — Member 4 public shell:** reusable `PublicHeader`,
`PublicFooter`, and `PublicLayout` components now exist. They are not mounted in
`App.jsx` and register no routes. Destinations are supplied by the integrating
code; missing destinations remain text. Member 1 must connect available routes
and session-aware integration. Member 2's catalogue retains its existing
header/main/footer and must not be wrapped unchanged in a second public shell.
Safety & Trust and Community Guidelines in the approved footer have no confirmed
route mapping. See [the public-shell contract](UI_COMPONENTS.md#member-4--public-shell)
for destination keys, design differences, and verified checks. This update does
not mark any proposed route as implemented.

**23 October 2026 — Member 4 feedback demos:** content-only
`features/public/LoadingDemoPage.jsx` and `features/public/ErrorDemoPage.jsx`
are ready for the assigned `/loading-demo` and `/error-demo` paths. **These
routes are not registered.** Member 1 owns registration inside PublicLayout,
available navigation destinations, and route integration checks. Both pages use
local, explicitly labeled Phase 1 demonstrations with working controls for
loading completion/reset, error retry/reset, and empty recovery. They introduce
no APIs, guards, mock sessions, or marketplace contract changes. See the
[state component contract](UI_COMPONENTS.md#member-4--loading-empty-and-error-states).

**23 October 2026 — Member 4 public information pages:** content-only
`features/public/AboutPage.jsx` and `features/public/HowItWorksPage.jsx` now
provide the assigned project introduction and planned project/service journey
explanations. **`/about` and `/how-it-works` are not registered.** Member 1 owns
their PublicLayout composition, route registration and available destinations.
No App, router, authentication, marketplace or profile implementation changes.
Both pages identify Phase 1 limitations; their copy derives from the documented
project baseline and their full-page layouts still require team approval because
dedicated public page specimens are absent from the current Figma file.
HowItWorksPage accepts the separately completed section through the optional
`howItWorks` React-node slot. That dependency is not copied or cherry-picked;
the detailed planned journeys remain usable without it. See the
[public information page contract](UI_COMPONENTS.md#member-4--public-about-and-how-it-works-pages)
for content sources, properties, verification and outstanding integration.

**23 October 2026 — Member 4 policy placeholders:** content-only
`features/public/TermsPage.jsx` and `features/public/PrivacyPage.jsx` reuse the
public information page layout. **`/terms` and `/privacy` are not registered.**
Member 1 owns route registration, PublicLayout composition and supplied
destinations. Both pages visibly state that they are placeholders awaiting
team-approved content; no approved legal/policy text was found in the repository.
They introduce no consent controls or claims about actual privacy practices.
Final policy text remains blocked on team approval (OD-17 in Known Issues).
See the [policy placeholder contract](UI_COMPONENTS.md#member-4--terms-and-privacy-placeholders)
for approval gaps, properties and verification. This update does not mark either
route or any legal/privacy obligation as complete.

### Public Layout

Landing, catalogues, service/project details, informational pages.

### Authentication Layout

Registration, login, password reset, onboarding.

### Student Layout

Student dashboard, proposals, services, orders, profile settings.

### Client Layout

Client dashboard, project management, proposals, checkout, orders.

### Administrative Layout

Super Admin and five committees, with role-aware navigation.

## 5. Navigation Rules

- Public content is discoverable without a mock account where appropriate.
- Protected pages check the intended role.
- Committee routes are unavailable through public registration.
- Users should receive clear access-denied messages.
- Order detail pages require authorization to the related order.
- Deep links should work during a frontend demo.
- Dynamic record routes such as `/projects/:projectId` are opened from their related records and are not shown as literal global-navigation links.
- Navigation labels should align with the approved design.

## 6. Prototype Tracking

Each SRS prototype should eventually have:

- Screenshot or Figma frame
- Primary role
- Main actions
- Validation states
- Empty/loading/error states where relevant
- Related functional requirement IDs
- Implementation/testing status

## 7. Route Change Process

Payments & escrow (dedicated page for Client and Student): `/payments` lists the
signed-in user's orders with their escrow state (status filter, pagination) and summary
cards (client: paid, held, release pending, released, refunded from `/client/dashboard`;
student: held, pending, payout, fees, disputed from `/earnings`). `/payments/:orderId`
(`features/payments/`) shows one order's amounts, the four-stage timeline and history, and
holds the actions: the client pays the first or final 50% (sandbox result: succeeds or is
declined), cancels (a funded order is refunded), and either party opens a dispute. Every
number and button comes from the backend (`GET /escrows`, `GET /orders/:id/escrow`,
`POST /payments/checkout`, `.../escrow/cancel`, `.../escrow/dispute`); nothing is stored in
memory. The old addresses `/checkout/:orderId`, `/escrow/:orderId`, `/client/payments`,
`/client/payments/overview` and `/Checkout` redirect here. Super Admin financial
management stays inside the Financial Overview. Orders still created by the in-memory
frontend flow have no backend id and show "Escrow unavailable" until the marketplace chain
is moved to the backend (Phase 3).

Authentication navigation (24 October 2026): successful registration starts the new account's session and opens `/`; successful login also opens `/` rather than a role dashboard or stored return URL. My workspace remains a separate role-aware navigation action. Public/application shells omit demo session controls and route inventories; protected route permissions are unchanged.

Orders navigation integration: the student and client workspace sidebars (which
also contain Profile) link to the existing `/student/orders` and `/client/orders`
pages. Links share existing sidebar spacing, focus/active states and mobile menu
behavior. The student public-profile About sidebar also offers Orders only to its
active owner. Lists remain role-guarded and filter by the current participant
before rendering records. No new Orders page or route is introduced.

Before changing a shared path:

1. Identify linked pages and navigation actions.
2. Notify affected module owners.
3. Update route configuration.
4. Update tests.
5. Update this document.
6. Update screenshot references if needed.

## Related Documents

M5 review fixes (24 October 2026) connect public `/students/:studentId`, `/clients/:clientId`, `/help`, `/help/:articleSlug` and `/support/contact`; `/profile/edit` requires the active student/client owner, and `/reviews/new` requires an active client. Reviews recheck completed-order ownership. See `frontend/src/features/profiles/MEMBER5_INTEGRATION.md` for identity and persistence contracts.

### Freelancer directory implementation

`/recommendations` is also connected to the public shell, navigation menu and marketplace footer. It supports explicit skills/category choices for simulated project, service and provider suggestions, with reasons, local feedback and unrestricted catalogue browsing. It requires no authenticated session because it uses only public listings. See [AI Features](../06-MODULES/AI_FEATURES.md#phase-1-skills-matching-demonstration--24-october-2026).

`/freelancers` is connected to the public shell and navigation. It browses providers of published services with search, category, skill and EGP starting-price filters. Cards link to registered `/services/:serviceId` pages. Full student-profile links await Member 5 identity reconciliation; this route does not complete FR-C06. See [Freelancer Discovery](../06-MODULES/FREELANCER_DISCOVERY.md).

- [SRS](../01-PROJECT/SRS.md)
- [User Roles](../02-REQUIREMENTS/USER_ROLES_AND_PERMISSIONS.md)
- [Frontend Architecture](../04-ARCHITECTURE/FRONTEND_ARCHITECTURE.md)


24 October 2026 routing integration: `/student/dashboard` now maps to the existing
`StudentDashboard` in the shared router content outlet. The shared navbar, layout
and student role guard are preserved. Mock sessions remain memory-only: refresh
requires signing in again before returning to the dashboard.

### Navigation entry points

- The landing footer links to the freelancer directory, skills matching, public information, Help Center, support contact, terms and privacy. Its UI previews disclosure links to the four existing public demonstration routes.
- Public sign-up opens role selection. Login resumes an authorized requested route or opens the account's workspace. Session expiry offers a return through sign-in. Error pages offer Home and Help Center.
- Signed-in navigation includes skills matching and support contact. Project details link to the client's public profile when available.
- Record-specific pages are reached from their owning flows. Project and service catalogues open details; client projects open edits and proposal review; student proposals and services open edits; orders open their workspace and eligible checkout; the Help Center opens articles. Student onboarding starts after registration and the work category follows the profile step.
- Committee workspaces and notifications have role-aware entry points and remain labeled placeholders. UI previews remain separate from protected workflows.
