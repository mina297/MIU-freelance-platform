# Freelancer settings — Phase 1 frontend

## Phase 2 Task 5 completion — 18 December 2026

Real account UUIDs use backend persistence behind the original eight-section
workspace. Existing global language/appearance controls now restore and save
both student and client preferences, with immediate display and error rollback/
Try again. The client keeps its original standalone editor; no settings page,
card, field, navigation redesign or CSS change was added.

Identity and contact groups validate independently, so errors in an untouched
hidden group cannot block a photo/identity save. Portfolio image removal now
calls its own backend DELETE and retains the item. Visibility policies also
control public presence and indexing metadata. Task 6 owns messaging endpoints;
its future creation flow can use the exported client-contact policy guard.

Real PostgreSQL restart persistence and signed-in browser photo/portfolio/client
preference checks passed. Slow-save failure/rollback/retry passed in the browser.
Original 390px account-settings horizontal overflow is recorded without changing
the layout. For exact test totals and boundaries see
[Task 5 completion verification](../07-HANDOVER/MEMBER1_BACKEND_TASK5.md#completion-verification--18-december-2026).

## Immediate actions and preloading — 18 December 2026

The original interface remains intact. Supported settings switches, contact saves
and workspace preferences now update immediately while their writes run in the
background. Failures restore the confirmed value and provide an explicit Retry
action in the existing feedback area. Rapid switch writes are serialized and
merge individual fields, so an older response cannot undo a newer choice.
Language/appearance also revert if their preference save fails.

Profile text edits use a temporary owner-only preview. Other writes always read
confirmed data, never that preview. Embedded editors close immediately; a failed
save reopens the editor with its draft and existing error feedback. Portfolio
save/delete changes appear immediately; failure restores the gallery and retains
the item/image draft for retry. Partial image failures keep the backend item ID.
Success is only announced after confirmation. Passwords, login/logout, verification
and financial operations retain their authoritative server checks.

Confirmed sign-in starts profile and student-portfolio reads in parallel.
Existing profile links also prefetch on pointer hover or keyboard focus. A bounded
30-second cache reuses successful data across owner pages, editors/settings and
portfolio views, deduplicates concurrent reads and retains already loaded content
while expired data refreshes. Refresh failure displays an error without replacing
loaded content; denied/missing responses remove the affected cached content.
Explicit Retry bypasses freshness. The cache and temporary previews live only in
memory, separate owner/public keys, and clear on sign-out, account switch or a
failed session check. Late responses cannot repopulate a cleared cache.

First-ever loads still need network/session confirmation, and a full browser
refresh starts a new memory cache. This does not promise offline availability,
instantaneous server writes or preloading unrelated members' marketplace/finance
screens. No CSS, page sections, cards or navigation layout were changed.

Latest direction, 18 December 2026: preserve the user's existing frontend exactly.
The shortened replacement UI has been removed. All eight original settings
sections, cards, fields, icons, completion controls and dialogs render through
the original `SettingsWorkspace`; backend persistence is attached behind them.
Client editing uses its original standalone route again. No settings CSS changed.
Private account details, workspace preferences and visibility flags use validated
owner-only server data. Unimplemented operations report unavailable without
replacing/removing their existing cards. This supersedes the replacement UI and
client navigation introduced in the earlier Task 5 follow-up below.

Phase 2 Task 5 follow-up, 18 December 2026: real student/client profiles now use
server account/professional editors, actual private-bucket account photos,
publication controls and saved language/appearance preferences. The native file
chooser no longer unmounts the page during focus-triggered session checks.
Legacy browser-backed settings below remain isolated previews. Notifications,
payments and account deletion are unavailable remotely. See the
[Task 5 handover](../07-HANDOVER/MEMBER1_BACKEND_TASK5.md) for endpoints, privacy,
verification and remaining acceptance work; this supersedes the earlier statement
that remote preferences are unavailable.

18 December 2026 update: the user explicitly requested remote-only accounts and
related profiles. Active profile routes now use the remote editor and backend
password/session security panel; the older browser-backed implementation below
remains an isolated preview/reference. Its account/profile keys are removed on
AuthProvider mount and are not migrated. Notifications, payments, preferences and
management panels are unavailable in the remote profile until their APIs exist.
See [Task 2 handover](../07-HANDOVER/MEMBER1_BACKEND_TASK2.md).

## Scope and integration

The student owner's existing Profile settings action replaces the profile's tabs
and content with eight settings sections inside the same profile shell. Account
Information opens first. At the user's follow-up request, the existing application
navigation temporarily displays the eight settings destinations in place of its
usual workspace links. The sidebar retains its existing icons, hover expansion,
materials and account utilities. The horizontal settings strip is removed in the
application shell. Top navigation uses the same destinations; mobile exposes them
through the existing navigation drawer. Short sidebars remain scrollable without
a visible scrollbar. This supersedes the original unchanged-navigation direction.
The profile summary header (avatar, name, ratings and owner actions) is hidden
while settings are open and restored on Back to Profile. Following the next
user refinement, the settings introduction/title/back row and generic preview
banner are also removed from application content. A compact Profile settings
indicator in the existing navbar doubles as Back to Profile; it retains existing
query parameters except `settings`. The current section supplies the main heading.
Relevant local-storage and simulation disclosures remain beside their controls.
The navbar's appearance/language shortcut and account-avatar dropdown are hidden
while settings are open, as requested. They return with normal profile navigation.
The normal avatar dropdown keeps My profile but omits the Edit profile shortcut;
the existing edit route and profile settings actions remain available. Its scroll
container retains wheel/touch/keyboard scrolling without a visible scrollbar.
The mobile menu remains available; Preferences and Account Management retain their
existing language, appearance and logout controls inside settings.
Back to Profile restores the previously selected profile tab and returns keyboard
focus to the settings action, and restores the original workspace destinations.
Section changes use React Router query parameters
without reloading. Unsaved drafts survive section changes and a return to the
profile while that workspace remains mounted; navigating away discards drafts.

Owner entry: `/profile?settings=account`. Section IDs are `account`, `professional`,
`security`, `notifications`, `privacy`, `payments`, `preferences`, `management`.
Unknown settings IDs fall back to Account Information. Existing owner views on
`/students/:studentId` can use the same query. Public preview and foreign profiles
cannot open settings. Existing `/profile/edit` remains the standalone compatible
editor for direct links and client workflows; the client settings button is unchanged.

Requirements reviewed: FR-S03, FR-S16, FR-X01–FR-X03, NFR-02, NFR-03 and NFR-18.
This frontend increment does not mark the full requirements complete.

### Navigation by content heading

The same inline, arrow-free heading list is shared by every settings section
with more than one content heading: Account Information (completion/contact),
Login & Security (password/preferences/sessions), Notifications (five groups),
Payments & Payouts (sandbox note/notifications/history link), Preferences (workspace/
communication), and Account Management (download/actions). Professional Profile
and Privacy & Visibility each have one content heading and remain ordinary links.
`settingsSectionHeadings` holds stable heading IDs; cards and management groups
provide unique scroll/focus targets. Mouse hover, touch label activation,
ArrowDown and Escape follow the same behavior for every expandable section.
Mouse departures use the original 150ms delay before closing, allowing movement between
the parent and child headings. Returning cancels the pending close. Keyboard focus
inside the list keeps it open; Escape, outside clicks and navigation still close
immediately. No additional layout or pointer animation is introduced.
Expanded lists use accent-colored text on a pale accent surface with a colored
leading border, distinguishing child headings from main workspace destinations.
Shared theme tokens provide the corresponding dark-mode colors; focus and hover
remain visible and the treatment follows RTL direction.

## Existing functionality reused

| Area | Integration |
|---|---|
| Profile navigation | Existing application links/sidebar/drawer for settings; original ProfileTabs return on Back. Isolated component previews retain the tab fallback. |
| Name, photo, location and professional editing | Existing ProfileEditPage, embedded with account/professional field groups; one profile storage contract. |
| Portfolio | Existing PortfolioSection, gallery, editor and confirmation dialogs. |
| Forms and confirmations | Shared Input, Select, Checkbox, Button and Modal. |
| Passwords | Existing local account store and password validation; owner change checks current password and replaces the existing salted verifier. |
| Appearance and language | Existing ThemeProvider and LanguageProvider; System appearance follows the OS through matchMedia. |
| Financial data | Existing participant Orders route; no duplicate checkout, client transaction page or fictional payout ledger. |

The earlier student dashboard's isolated reminder demo remains unchanged; it is
not a notification delivery system. Real notification/security/privacy/payout
services do not exist in the current project and are represented honestly below.

## Content and persistence

Account Information shows two stacked cards, identity followed by contact and
personal details, without inner tabs or additional routes. Both cards use an
accent border on the leading edge; email and phone share one desktop row and
stack on narrow screens. The settings sidebar remains unchanged.
Above both cards, a compact Profile completion card shows a red progress bar,
percentage badge and the next missing field with its contribution. Hover,
keyboard activation or touch opens a checklist of completed/missing fields;
the checklist aligns to the right of the card and hides its scrollbar while
retaining wheel, touch and keyboard scrolling.
Escape closes it. Missing-field actions open the matching editor and focus its
control. Completion reads saved public profile and private account fields only,
so drafts never increase it. Demo weights total 100: phone 20; photo, name,
headline, bio and skills 10 each; languages, location (country and city),
availability, study, experience and EGP rate 5 each. Portfolio saves remain
independent. This display does not represent identity verification or access
eligibility. The previous Professional Profile completion card is removed.
The identity card has a compact summary: photo with a camera upload
button, draft name, owner-only current sign-in email and Demo Mode badge. Cancel
and Save changes sit at the end of this header and wrap below on small screens.
The camera remains available in viewing mode: it directly opens the native image
picker and enters identity edit mode, allowing Save/Cancel after selection.
The six identity fields use three columns on desktop and one on narrow screens.
PNG/JPEG uploads retain the existing 2 MB preview limit and can be removed.
Both cards preserve independent drafts; Cancel restores the saved identity and photo.
One identity save persists public name/photo/location and private identity fields;
if the public write fails, the private write is rolled back. Contact saves merge
only requested email/phone, preserving other saved fields and identity drafts.
The contact card shows one email field and one phone field, initially
read-only. A circular pencil action at the top end of the card enables both
fields and reveals Save changes/Cancel. Saving or cancelling closes editing.
The extra requested-email field and inline Change buttons are removed.
The displayed email uses the saved local request or falls back to the current
sign-in email; these edits remain local requests and
never imply email verification or change sign-in credentials. The neutral Local
demo badge replaces any unsupported verified status from the visual references.

Editable settings forms share a red circular pencil action: identity/photo,
professional details, contact details, password, demo payment methods and
workspace preferences. Fields start locked and Save/Cancel appear only after
entering edit mode. Successful saves and Cancel return to viewing; validation
or storage failures preserve editing and the draft. Standalone profile editing
keeps its existing direct-edit workflow. Portfolio items retain their existing
pencil/modal editor. Toggle-only cards stay immediately interactive and autosave
without a pencil or Save/Cancel; exports, logout and account requests remain
ordinary actions.

- Account: public name/photo/location use existing profile overrides. Private
  username, requested email/phone, country, city and optional birth date use the
  owner settings record. Current sign-in email is read through a safe owner-only
  account selector. Requested contact changes do not change login credentials,
  verify ownership or send messages. Username uniqueness is not checked.
- Professional: headline, bios, skills, EGP rate, availability, languages, links,
  experience and education use the existing editor. Saved experience and education
  appear on the profile. Completion is derived from saved profile fields.
  Portfolio saves independently through its existing controls.
- Security: current/new/confirmation password fields, reveal control and strength
  meter; a successful change works with subsequent local demo sign-in. No plaintext
  password is stored in settings, audit entries or exports. Two-factor and security
  notification toggles are simulations. Only the current in-memory session is known;
  the all-devices action explicitly signs out this browser only after confirmation.
  The security view now stacks password, preferences and session cards at all
  widths, following the latest reference, with a leading red border on each.
  Current password spans the card, with new/confirmation fields side by side
  on desktop and stacked on mobile. Strength sits at the bottom start and
  edit-only Cancel/Update password actions at the end. The session's demo logout
  action sits beside the browser details on desktop and wraps below on mobile.
  This supersedes the earlier two-column desktop layout. Inputs use 44px
  heights, with independent accessible reveal buttons and a compact strength meter.
  Preferences reuse the existing switch rows with short descriptions. Only this
  section's spacing/type sizes change; password validation, storage, confirmations
  remain intact. Security switches save immediately without Save/Cancel controls.
- Notifications: project, message, order, review, verification, announcement and
  channel preferences persist locally. No notification or email is delivered.
  Hovering Notifications in the navbar reveals an indented list directly beneath
  that item with the five existing group headings. The list stays inside the rail,
  pushing later destinations down. There is no adjacent arrow; tapping the
  Notifications label itself opens/closes the list on touch devices.
  ArrowDown enters the list and Escape closes it. Choosing a heading opens the
  Notifications section and scrolls/focuses its group using stable hash anchors.
  The normal Notifications link still opens the whole section. The same inline
  list works inside the mobile drawer, with RTL and existing theme colors.
  All 14 options use red on/off switches with a short description underneath each
  label, including the two delivery channels. Native checkbox switch semantics,
  linked descriptions, keyboard/focus support and RTL thumb direction are retained.
  Each notification switch now saves immediately on change, without Save/Cancel
  buttons. A failed write leaves the switch at its last saved value and displays
  an error; clicking again retries. Successful saves provide inline feedback.
  All settings switches now follow this immediate-save behavior, including
  security, privacy, transaction alerts and email communication. Switch cards do
  not contain Save/Cancel buttons. Payment-method and workspace-preference forms
  keep their own explicit actions separately; saving a switch neither commits nor
  discards unrelated form drafts, or applies an unsaved appearance/language choice.
  Storage keys are unchanged.
- Privacy: local public-profile availability, visible availability text/contact
  links and contact action respect the saved flags. No online or last-active
  tracking is invented. Rate visibility filters the local public-profile view
  model. Search indexing/message delivery permissions remain stored preferences,
  without server enforcement. These controls are not production authorization.
- Payments: the fake saved-methods editor was removed. The tab now shows a sandbox
  note (EGP only, two escrow instalments, platform fee on release; no card/account
  details or real payouts), the notification toggle, and a payout-history card that
  links to the dedicated Payments & Escrow page (`/payments`), which holds the real
  per-order amounts. The `methods`/`preferred` draft fields remain in the model only
  for backward-compatible stored settings.
  Currency is fixed to EGP.
- Preferences: English/Arabic and Light/Dark/System apply via shared providers on
  Save. Saved student preferences restore after sign-in; a new provider retains
  the original light default before sign-in. Time zone/date format affect the
  settings date preview. Email communication remains a local preference.
- Management: owner-only JSON export includes saved public profile, portfolio and
  settings, excluding account credentials and other users. Logout ends the current
  session. Deactivate/Delete confirm and record a **simulated request only**; they
  do not disable login, erase records, or claim a backend deletion. Delete requires
  typing `DELETE`. Actual lifecycle integration awaits approved backend policy.

`miu.freelancer-settings.v1` stores versioned records keyed by student ID.
Section writes validate and merge the latest stored record to preserve other
sections/accounts. Storage failures keep drafts and never report success. Invalid
saved settings are surfaced; corrupted privacy data hides the local public view.
Cancel restores the latest saved section; embedded profile editors also retain
their latest successful save as the Cancel baseline. Professional saves omit
account fields, preventing an older mounted form from overwriting newer name/photo
edits. Profile and portfolio data use their established storage keys.

New Arabic copy follows the existing draft dictionary and still needs team review.
No backend, database, dependency, real financial operation or sensitive session
persistence is introduced. Local browser storage is a prototype convenience.

## Validation

Shared heading-menu follow-up: three targeted navigation/route tests, ESLint and
production build passed. The Chrome regression hovered every multi-heading section
and followed every registered heading to its focused target. It also verified that
single-heading sections have plain links, while notification keyboard/touch
behavior, responsive layout and existing settings interactions remained working.

Security layout and universal-switch follow-up: eight targeted route/account tests,
ESLint and the production build passed. Chrome confirmed independent password
reveal controls, password replacement/sign-in, immediate switch persistence and
rollback on failed storage. It also checked that every switch is outside a form
and has no Save/Cancel buttons in its card; payment-method drafts remain unsaved
and draft appearance remains unapplied when their separate switches change.
Security light English desktop/mobile and dark Arabic mobile screenshots were
inspected; the desktop view uses two columns and the mobile cards stack without
document overflow. Real-device/assistive-technology review remains pending.

Sidebar follow-up: five targeted navigation/profile route checks, ESLint and the
production build passed. The Chrome regression passed with settings links in the
existing rail/drawer, no horizontal settings strip, and restoration of the exact
original workspace destinations on Back. At 1440×650, the last settings link
remained reachable and computed scrollbar width was `none`; the short-sidebar
screenshot was inspected. English/Arabic desktop/mobile checks also passed.

Model tests cover owner/role/session checks, account isolation, independent section
merges, invalid contacts/date/time-zone/toggles/methods, failed and corrupt storage,
and owner-only export. Password regression verifies wrong-current/weak/mismatch
rejection, no mutation on failure, hashed replacement and subsequent sign-in.
Rendered-route checks cover all eight selections, unknown IDs, unchanged shell,
and visitor/client/foreign/public-preview denial.

`frontend/scripts/check-freelancer-settings.mjs` provides an isolated Chrome
regression harness. It passed with Chrome on 3 December 2026, exercising profile
navigation, account/professional edits without stale-field overwrite, validation,
draft retention, Cancel after Save, local persistence, storage-write failure,
private public-preview behavior, fictional method add/preference/removal,
current-password change and subsequent sign-in, saved appearance restoration,
OS-following System mode, language/RTL, JSON export, delete confirmation and typing
guard, tab keyboard navigation and Back to Profile focus restoration. All eight
sections had no document overflow at 1440px and 390px in English and Arabic.
Light English and light/dark Arabic screenshots were generated; English mobile
and Arabic desktop/mobile samples were visually inspected. Browser artifacts
are ignored under `frontend/artifacts/freelancer-settings/`.

The targeted automated run executed 27 tests: 26 passed and the translation
coverage check identified two missing dictionary keys. Both translations were
added and that check passed on its focused rerun. ESLint, production build and
diff whitespace checks passed. The build retains the existing chunk-size advisory.
The full test suite was not rerun. Real-device and assistive-technology review
remain pending; no production service or security assurance is claimed.
