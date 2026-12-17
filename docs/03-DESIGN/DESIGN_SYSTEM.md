
---
title: Design System
type: design-system
status: draft
tags: [MIU, design-system, UI]
---

# MIU Freelance Platform — Design System

### Profile action colors — 3 December 2026

Profile header actions now use the primary brand token for the filled action and
both borders. The former `--theme-accent` fill is intended for readable accent text
in dark mode and incorrectly produced a pink button. Filled labels use the shared
on-primary color; dark outline labels/icons use primary neutral text for readability
rather than dark-red text on a dark surface. Light appearance, button geometry,
motion, labels and navigation remain unchanged.

### Plain black footer — latest direction, 3 December 2026

The latest instruction supersedes earlier footer washes. All footer variants use
a flat `#000000` surface in both themes, with off-white text, gray supporting
copy/dividers and white keyboard focus. Footer-specific tokens have no dark
palette override. Red gradients and red top-edge colors are removed from the
footer only; sizes, spacing, typography, navigation and global colors are intact.

### Matching footer treatment in light mode — 3 December 2026

Both footer variants consume dedicated footer surface, text, muted text, divider,
focus and accent tokens. Light uses the existing subtle neutral surface, a 3% red
wash at the gradient end, a 20% red top edge and dark readable text. Dark retains
its previous neutral surface with the reduced 14% red wash and 40% red edge.
Shared and preview footers use the same tokens. Footer layout, typography,
spacing, navigation and motion are unchanged; global brand colors are unchanged.

### Dark footer red reduction — 3 December 2026

The footer uses dedicated accent/border tokens. Dark mode blends only 14% brand
red into its neutral inverse surface for the gradient end, and 40% for the thin
existing top border. The brand red elsewhere and light footer colors remain
unchanged. Text, layout, spacing and interactions are unchanged.

### Dark timeline fill correction

Timeline badges used `--brand-red-muted`, whose inherited light-theme definition
mixes white into the red. Dark mode now aliases that decorative-fill token to
`--brand-red`, so step badges, timeline lights and other consumers use the chosen
hero-door red without a pinkened gradient stop. Readable text still uses separate
accent/text tokens. Light mode and timeline geometry/motion are unchanged.

### Hero door red reference — latest direction, 2 December 2026

The latest 66 × 108 hero door crop supersedes the earlier Sign In reference.
Dark-only brand tokens use sampled door reds: `#840b1b` primary, `#7b0b18` hover
and `#520a12` deep edge/shadow. The shared dark palette inherits these through
existing brand mixes for consistent buttons, highlights, borders and gradients.
Light red remains `#c0001a`; neutrals, artwork, layout, typography, animation and
functionality are unchanged.

### Red replaces burgundy — 2 December 2026

The latest instruction supersedes the earlier red/wine refinements below. Shared
brand red is `#c0001a`, the established MIU red previously used by the student
workspace. Hover/deep shades retain 90%/85% of this red rather than the older
near-black wine blends. Muted red uses an 80% red/white mix for readable labels.
Shared hero bases, gradients, light secondary actions and inverse backgrounds
reference this red family instead of hardcoded burgundy. Neutral dark controls,
lightened off-white surfaces, layouts and theme behavior remain intact.

### Neutral and dark accent refinement — 2 December 2026

The shared light neutrals now use nearly neutral warm off-whites: `#faf9f7`
canvas, `#f5f4f2` subtle surfaces and `#fbfaf9` fields. Warmth remains restrained;
white cards still separate from the canvas. Supporting text, control borders and
dividers use neutral grays rather than brown-beige. Light-mode brand reds are
unchanged by this refinement.

Latest user direction restores the earlier dark crimson/coral shades. Both themes
again inherit brand primitives from `styles/brand-palette.css`; dark accent surface,
raised, border and canvas blends return to 18%, 30%, 60% and 8% respectively.
The dark-only wine overrides and shared image-icon filter are removed. The lighter
light neutrals and more neutral dark supporting/secondary/inverse colors remain.
Layout, typography, animation and theme behavior are unchanged.

### Shared color system — 2 December 2026

The current site-wide color unification supersedes earlier role-specific palette
directions below. The established `#a00018` crimson remains the light action color;
dark mode retains the established crimson treatment after the latest correction.
`frontend/src/styles/brand-palette.css` owns brand primitives;
`frontend/src/theme/theme.css` owns complete light/dark semantic palettes and
compatibility aliases used by CSS and Tailwind. No role or page may redefine the
shared brand, surface, text, border or state tokens locally. Component-specific
material aliases may reference them to retain existing glass and gradient effects.

Light uses the existing student workspace's warm off-white canvas, white surfaces,
warm neutral text/dividers and restrained crimson washes. Dark uses the existing
charcoal canvas, elevated gray surfaces and softer readable accents. Semantic
tokens cover primary/secondary actions, on-action text, accent surfaces, canvas,
fields, overlays, supporting/muted text, dividers/control borders, success/info/
warning/error pairs, ratings, hover/active/focus/disabled states and modal scrims.
`--color-*`, `--surface-*`, `--ink-*` and `--border-*` resolve to that same system.
Disabled shared controls use the shared disabled pair directly.

The document loads tokens before the startup loader. ThemeProvider remains above
the router, preserving the selection during navigation. The existing light default
on a fresh load remains unchanged. White on crimson/inverse banners and raster/SVG
artwork colors are intentional; page content uses theme-aware surfaces and text.
Layout, typography, animation, routes and business behavior are unchanged.

See the [color audit report](../07-HANDOVER/COLOR_SYSTEM_UNIFICATION.md) for the
file inventory, route coverage, browser evidence, tests and remaining limitations.

### Student glass dashboard — 26 November 2026

Palette follow-up supersedes the stronger pink/burgundy light treatment below.
The user's admissions screenshot supplies sampled colors: `#f8f7f4` canvas,
`#ffffff` cards, `#dedad4` decorative borders, `#1e1c18` text, `#c0001a` primary
red and `#fef2f3` pale red wash. Secondary copy uses warm gray `#706c65` for
readability (4.87:1 against the canvas); white on the primary red is 6.45:1.
The welcome card uses a pale wash/red edge and the third stat uses a red value
and edge on white, keeping saturated red for actions and emphasis. Tokens are
scoped to the student and client workspaces' light mode in `shared/dashboardThemePalette.css`
(Super Admin mapping: `shared/adminDashboardTheme.css`, 17 December 2026),
including its navbar/profile. Glass, rounded corners, sidebar resizing and all
components/workflows remain. Dark mode keeps its current palette.
Browser inspection confirmed the sampled red/border/canvas and no desktop
overflow. Production build passed.

The side-navigation hover refinement uses a compact 76px icon rail that expands
to 216px on desktop hover or visible keyboard focus. The content inset changes
from 108px to 240px when the rail opens, letting the existing content/card resize
beside it without overlap. The glass backing and labels reveal with short
transform/opacity transitions.
Keyboard and reduced-motion reveals are immediate. Coarse-pointer desktop and
mobile keep accessible navigation without requiring hover.

The supplied video guides the student dashboard's frosted cards, bright edges,
soft shadows and expanded side rail. Current user direction preserves the site's
crimson/burgundy/pale pink palette through existing brand tokens. A CSS gradient
scene supplies depth behind translucent surfaces; no photo, chart, calendar or
additional UI component is introduced. The existing welcome card and third stat
card carry the brand accent. The student's side rail uses horizontal labels and
a light selected pill. Public/client/staff styling remains outside this scope.
Dark mode, mobile/RTL and solid-material accessibility fallbacks are included.

### Student profile reference — 26 November 2026

Latest profile palette removes rose backgrounds and red-tinted shadows. Website
red remains the action/accent color; light details use beige `#f4efe6`/`#f4f1eb`,
with neutral borders/shadows and an off-white canvas. This includes skill chips,
avatar placeholders, preview notices and the student navbar's light hover/avatar
surfaces while the profile is open. Dark mode keeps dark neutral surfaces.

Side-layout spacing follow-up removes the profile shell's desktop centering cap
and reduces its leading page padding to 8px. The outer card fills the available
workspace, leaving about 16–24px beside the expanded/collapsed rail. Top navigation
and mobile keep their current spacing; the rail's no-overlap inset is preserved.

The existing profile shell now groups the hero, tabs and information cards in
one padded glass container over a brand-tinted background. The shell uses 32px
corners, inner panels use the shared 20px panel radius and action buttons use
the website's pill corners. Mobile reduces wrapper padding. Dark mode and solid
fallbacks for reduced transparency/high contrast are retained; no content or
new UI component is introduced. The container naturally resizes with the
student sidebar's inset. Browser geometry checks confirmed no rail/card overlap
at 1440px and no document overflow at 390px; production build passed.

Typography is moderated after the user's follow-up: name up to 38px,
headline 18px, section headings 22px, body 17px and tabs 15px. The two header
actions use a 208px desktop column, 14px labels, 16px icons and 44px minimum
height. Mobile uses 28px names, 20px section headings and 16px body text.
Existing layout, colors and
content are preserved; action width and heading wrapping accommodate the type.

The owner student profile follows the user-supplied student reference: a white
identity card with avatar and two stacked actions, underline tabs, a primary
About/Skills/Portfolio column and secondary statistics/information cards. The
actions read View public profile and Profile settings. Theme tokens, existing
fictional/public profile fields, 44px action targets, keyboard tabs and mobile
stacking are retained. The client profile is not given the student design.
Absent education, experience, skills, portfolio, languages and reviews have
explicit empty states; the reference's sample identity and stats are not copied.

### Local account disclosure — 26 November 2026

The approved local account demo adds concise English/Arabic persistence and test
credential disclosures to auth/setup/admin screens. Explicit local-demo wording
is permitted here so saved browser credentials cannot be mistaken for production
authentication. This supersedes the blanket exclusion of “demo” below; unfinished
feature scaffolding labels remain excluded. Existing form/table/mobile styles and
accessible labels are reused.

### Interface wording — 24 November 2026

User direction replaces development labels (Phase 1, Demo, Prototype, Coming Soon,
and similar scaffolding) with concise product language throughout translated UI.
`i18n/productCopy.js` owns reviewed English/Arabic wording for the existing stable
message keys; `translate()` resolves these before the legacy dictionaries. This
does not transform user-authored content, create testimonials, invent activity or
change permissions, record identifiers, or data lifecycles. Add explicit wording
here when retiring another legacy key; do not strip words with a runtime regex.

Unavailable integrations retain factual copy, for example Google is not connected,
payment confirmation makes no charge, and support requests stay in the browser.
Legal pages do not invent an approved policy. Profile setup retains its current
layout and selection behavior with natural labels and a concise session notice.
The profile editor omits internal record IDs and storage implementation details.
This changes UI text only; the documented project scope remains applicable.

Validation: production build and ESLint passed. Updated content, authentication,
profile, checkout, order, proposal and public-page checks passed on rerun. The
localization regression also renders every registered route in English/Arabic and
rejects development labels in visible text; separate checks preserve interpolation
and user-authored text. Live browser visual review was not performed for this update.

### Button decoration — 24 November 2026

At the user's request, diagonal up-right arrows are removed from action buttons
and button-style links across navigation, public pages, discovery, profiles,
orders, dashboards and chatbot guidance. Labels and destinations remain intact;
directional navigation controls retain their functional icons. This presentation
change supports NFR-02/NFR-03 and introduces no permission or workflow changes.

Follow-up: affected action buttons keep their former intrinsic width by splitting
the removed icon's width and gap equally around the centered label through
`styles/button-labels.css`. Existing heights, padding and responsive sizing remain
in effect. Full-width order actions retain their width and center their text.

### Shared hero navbar — 24 November 2026

All top navigation headers now share `useScrollHeader`: after scrolling below the
header height, downward scroll hides the bar and any upward scroll reveals it.
Near the page top it stays visible. Landing, account, public and authentication
headers use the same behavior; desktop side navigation stays fixed, while its
mobile top bar follows scroll direction. Route changes reset visibility. Focus,
expanded menus and open drawers keep navigation reachable. Motion uses the
existing 160ms transform transition and ease-out curve, with no transition under
reduced motion. Scroll listeners are passive and removed when disconnected.

All authenticated pages with top navigation now use the same glass
navigation classes from `publicHeaderAppearance.css` for the signed-in top header.
The enclosing account bar is transparent with landing-page spacing; destination
pills, language, appearance, help, account and mobile-menu controls share the
landing treatment in both themes. Role-specific destinations and account actions
remain available. The optional side rail keeps its existing layout. This applies
to dashboards (including Overview), profiles and other account routes, and does
not replace the routed content or reset drafts.

The hero's glass navigation treatment now belongs to `LandingHeader` itself.
`publicHeaderAppearance.css` provides the same control sizes, pill shapes,
translucent surfaces, light/dark treatment and responsive spacing on public
pages and other layouts using that header. The outer header background is
transparent across these pages in both themes; the homepage alone retains its
artwork overlap. This supersedes the
homepage-only navigation appearance described below; destination and account
behavior remain unchanged (FR-V01, FR-V03–FR-V05, NFR-02–NFR-03).

Navbar-to-content spacing: the shared header reserves its own height in normal
flow outside the homepage overlay. Its bottom padding is 12px on desktop and
8px on narrower screens. Marketplace and public information introductions use
`--public-page-start` (24–40px), replacing their former 48–80px top padding.
This keeps the page directly beneath the navbar with a compact reading gap;
the homepage artwork and copy keep their existing overlay spacing.

### Shared crimson in both themes — 24 November 2026

At the user's direction, the light interface now uses the hero artwork's deep
crimson family across public pages, authentication, marketplace, profiles,
dashboards and shared controls. `frontend/src/styles/brand-palette.css` owns
`--brand-red` (`#a00018`), with hover/deep shades mixed with black and muted,
border, soft and tint shades mixed with white. Adjust this source rather than
adding unrelated reds. Tailwind `miu-red` utilities, theme accent surfaces and
feature styles consume the same palette; translucent brand shadows retain their opacity.

The same brand tokens now apply in both themes, superseding the earlier light-only
palette. Dark primary actions, including header sign-up and homepage search/actions,
use the same `#a00018` and hover shade as light mode. Dark accent text uses the
shared border shade and focus uses the soft shade to retain readable contrast;
dark neutral and semantic surfaces remain theme-specific.
Status/error colors, official logos and raster artwork keep
their own colors. This is a presentation change supporting NFR-01–NFR-03; routes,
permissions and mock workflows are unchanged. The palette contrast checks cover
white button labels, red links, tinted surfaces and pale text on crimson banners.
Homepage, projects and sign-in were visually reviewed in desktop Chrome; full
route-by-route, real-device and assistive-technology acceptance remain separate.

Earlier light-palette validation: production build and ESLint passed; all 354 tests passed, including
the palette contrast checks. A source comparison also confirmed that all 233
existing declarations under explicit dark-theme rules retained their values.

Shared-theme palette validation: all five theme/render and contrast checks passed,
along with ESLint and the production build. The build retains its existing bundle
size advisory. Browser visual review was not performed for this palette update.

Dark burgundy follow-up: tinted surfaces, raised accent surfaces, borders, glass
panels, category states, timeline connectors, selection and the theme toggle now
derive from the same crimson palette. Homepage and hero overrides consume these
tokens instead of separate wine/purple literals, including the journey cards and
reduced-transparency surfaces. Shared hero gradients use crimson and its deep
shade in dark mode. Contrast checks resolve the actual mixed tokens for both the
global theme and homepage, including the raised accent surface.
Project, service and marketplace-preview hero bases also switch to the deep
crimson token in dark mode; their light-mode fallbacks remain intact. Error
surfaces use the same red family, while success, info and warning semantics retain
their distinct colors. All seven theme/homepage/contrast checks passed.

Latest homepage hero background choice — 12 November 2026: use white (`#ffffff`) for the light-mode hero canvas and its artwork edge fades, superseding the previous beige backdrop. This is scoped to P-01.

## 1. Purpose

Define a consistent visual language for the platform.

The approved Figma design remains the primary visual reference. This document records implementation guidance and must be updated with final design tokens.

## 2. Design Direction

The interface should feel:
- Professional
- Modern
- Trustworthy
- Accessible
- Clear
- University-appropriate
- Consistent across roles

**Hero headline:** Your Talent. Real Opportunities.

For the implemented P-01 landing page, the supplied “MIU Freelance desktop” frame (`8:2656`, inspected 23 October 2026) uses **Find real work. Build your reputation.** Its Inter body type, Playfair Display hero, `#b91c2b` primary, `#fdf2f3` blush and `#f8f8f9` muted surfaces reuse the existing frontend theme. The current shared public navigation remains in place. See [Landing Page](../06-MODULES/LANDING_PAGE.md) for prototype behavior and intentional adaptations.

## 3. Branding

### Implemented premium theme — team direction, 24 October 2026

Mina requested that all existing interfaces adopt the Member 2 marketplace's
premium visual language. This is an implementation adaptation authorized by the
team leader, not a claim that the source Figma frames have been revised.

The shared theme lives in `frontend/src/styles/premium-theme.css`, imported by
`index.css`. Tailwind semantic colors expose the same palette to utility-based
profile, review and support components.

| Token | Value | Purpose |
|---|---|---|
| `surface-page` | `#efe9ed` | Warm page backdrop |
| `surface-muted` | `#f5eff3` | Secondary surfaces and table headers |
| `ink-primary` | `#35212c` | Headings and primary text |
| `ink-secondary` | `#6a5864` | Body and supporting text |
| `border-soft` | `#c7b3bf` | Clearly separated cards and panels |
| `border-control` | `#9f8191` | Input boundaries |

Cards use a 20px radius and restrained plum shadows; form fields and shared
buttons use 14px radii. Dashboard and information-page headers use dark burgundy
gradients, while authentication, profiles and support retain lighter blush
surfaces. Financial summaries use the dark treatment. Semantic success, warning,
error and information colors retain their meaning. MIU logos retain their aspect
ratio and original colors. The marketplace and home retain their distinctive
compositions within this shared palette.

Existing navigation, guards, data, validation, loading/empty/error states, focus
behavior and responsive structures are preserved. This covers implemented
interfaces and styles routing placeholders without implementing their planned
features. See the [premium UI handover](../07-HANDOVER/PREMIUM_UI_ALIGNMENT_2026-10-24.md)
for coverage, verification and the remaining browser acceptance work.

The planned visual identity uses MIU-inspired colors.

### Branding Rules

User-approved dark logo edition — 19 November 2026: for dark mode, the team explicitly requested swapping the anniversary logo's black and white details while keeping crimson. This authorizes the color-only exception to the original-color rule below. The `miu-logo-dark` SVG filter in ThemeProvider masks red pixels and inverts neutral colors on the original transparent image. The root dark-theme selector applies it to shared and dashboard-export logos instead of the previous rose glow. Light mode retains the original appearance. Geometry, meaning and navigation remain unchanged. ImageGen alternatives were rejected because they changed fine details; no generated logo asset is consumed.

Validation: production build, ESLint and both shared-theme tests passed. Browser visual verification remains pending because the local preview connection timed out.

- Preserve the official MIU anniversary logo's original proportions and colors.
- Do not stretch, recolor, or reconstruct the logo inaccurately.
- Do not claim university approval that has not been granted.
- Use the approved Figma assets when available.

### Color Tokens

Final hex values must be taken from the approved Figma styles.

Suggested token names:

| Token | Intended Use |
|---|---|
| `primary` | Primary brand actions |
| `primary-hover` | Interactive hover state |
| `background` | Page background |
| `surface` | Cards and panels |
| `surface-muted` | Subtle sections |
| `text-primary` | Main text |
| `text-secondary` | Supporting text |
| `border` | Dividers and controls |
| `success` | Successful status |
| `warning` | Attention required |
| `danger` | Errors and destructive actions |
| `focus` | Keyboard focus indicator |

These are semantic names, not approved color values.

### Application dark palette — 25 October 2026

The shared `ThemeProvider` above routing owns one in-memory light/dark choice.
Every fresh page load starts light. Internal navigation preserves the selected
theme; refreshing resets it. No local/session storage or OS appearance lookup
is used. The root `data-theme` attribute also covers native top-layer dialogs and
portal content mounted beneath the document element.

| Token | Value | Purpose |
|---|---|---|
| `theme-canvas` | `#141518` | Deep charcoal canvas |
| `theme-subtle-surface` | `#1b1c21` | Inset and secondary surfaces |
| `theme-surface` | `#25262c` | Raised cards |
| `theme-field` | `#191a1f` | Input surfaces |
| `theme-overlay` | `#2b2c33` | Dropdowns and dialogs |
| `theme-hover` | `#303139` | Neutral interaction and decoration |
| `theme-divider` | `#48454f` | Card boundaries and separators |
| `theme-accent-surface` | `#38232d` | Burgundy selection and accent surfaces |
| `theme-border` | `#89838f` | Control boundaries with visible contrast |
| `theme-text` | `#f4f1f3` | Primary off-white text |
| `theme-muted-text` | `#bfbac3` | Supporting text |
| `theme-accent` | `#ffa9bd` | Readable rose accents on dark surfaces |

Primary actions retain crimson fills with white text. Keyboard focus uses
`#ffc3d2`; logos retain their original colors on fitted warm off-white backings
in dark mode and dark footers. A 6px radius, restrained inset edge and soft shadow
replace the former protruding white halo. Backings stay within existing image
bounds, preserving layout dimensions. Light headers retain transparent logos. The light palette
remains the existing design through explicit original-color fallbacks. Success,
warning, information and danger have separate readable text/surface pairs.
`frontend/src/theme/theme.css` owns shared values; homepage aliases refer to
these values. See [Global theme handover](../07-HANDOVER/GLOBAL_THEME_2026-10-25.md)
for controls, route coverage and verification limits.

The 26 October repair loads shared CSS directly from `ThemeProvider`. Do not
map decorative rings, card separators and input outlines to the same token.
Keep translucent artwork translucent. Homepage styles must not override global
placeholder behavior or shared headers. Standalone appearance controls reserve
space in normal flow; shared layouts retain their header control.

## 4. Typography

Use the typography family approved in Figma.

Establish consistent levels:
- Display heading
- Page title
- Section heading
- Card heading
- Body
- Supporting text
- Caption

Text must remain readable at mobile sizes.

Use correct fonts and spacing for any supported Arabic interface.

## 5. Spacing

Prefer a consistent spacing scale such as:
- 4px
- 8px
- 12px
- 16px
- 24px
- 32px
- 48px
- 64px

Actual spacing should follow approved Figma specifications.

## 6. Layout

### Desktop
Responsive multi-column layouts with appropriate maximum content widths.

### Tablet
Reduced columns and adapted navigation.

### Mobile
Single-column layouts for most content, readable forms, and touch-friendly controls.

Avoid horizontal overflow.

## 7. Components

Use **Hire Talent** as the design reference for every new dropdown unless the project team explicitly requests a different design. Reuse the shared `Dropdown` component and its panel and item styles for the surface, border, shadow, spacing, rounded corners and hover feedback. Keep the trigger and panel connected so the menu closes immediately when the mouse leaves both. Support click, touch, keyboard activation and Escape.

Common interface components include:
- Buttons
- Inputs
- Textareas
- Selects
- Search
- Cards
- Badges
- Alerts
- Dialogs
- Tables
- Tabs
- Pagination
- Navigation
- Profile elements
- Order status indicators
- Loading skeletons
- Empty states
- Error states

See [UI Components](UI_COMPONENTS.md).

## 8. Visual Interaction Rules

- Hover states should be noticeable but subtle.
- Focus indicators must remain visible.
- Animations should not distract from essential tasks.
- Loading indicators should communicate progress.
- Buttons must have disabled and loading variants.
- Destructive actions require confirmation when appropriate.

### Optional Effects

Subtle button glow and custom desktop cursor effects are optional enhancements.

Do not compromise usability or accessibility to include them.

## 9. Accessibility

Target WCAG 2.1 AA where practical.

Important requirements:
- Keyboard accessibility
- Logical tab order
- Visible focus
- Meaningful labels
- Contrast
- Alternative text
- Accessible dialog behavior
- Understandable errors
- Reduced-motion considerations

## 10. Localization

The English/Arabic interface implementation and draft translation approval
boundaries are documented in [Localization](LOCALIZATION.md). English is the
first-visit default; language persists independently of the in-memory theme.

The interface should accommodate translation.

Design for:
- Different text lengths
- Right-to-left layout when applicable
- Consistent EGP values
- Preserving original message content
- Correct alignment and directionality

## 11. Status Presentation

Use consistent labels and visual treatments for:
- Pending
- Approved
- Rejected
- Active
- Suspended
- In Progress
- Delivered
- Completed
- Disputed
- Refunded
- Failed

Color must not be the only indication of status.

## 12. Design Review Checklist

- [ ] Matches approved Figma
- [ ] Consistent branding
- [ ] Consistent typography
- [ ] Responsive layout
- [ ] Accessible controls
- [ ] Correct interactive states
- [ ] Readable content
- [ ] No unnecessary visual effects
- [ ] No broken or distorted assets

## Related Documents

- [Pages and Routes](PAGES_AND_ROUTES.md)
- [UI Components](UI_COMPONENTS.md)
- [Frontend Architecture](../04-ARCHITECTURE/FRONTEND_ARCHITECTURE.md)

## Homepage motion refinement ? 3 November 2026

Homepage entrances reveal once per mount, using small travel and 240?280ms transitions. Returning to viewed content must not hide it. Keep informational cards visually static; reserve hover feedback for interactive elements and gate it to fine hover pointers. Search hints must remain mutually exclusive with placeholders in both themes. Preserve reduced-motion and pause behavior. See [homepage review](../07-HANDOVER/HOMEPAGE_POLISH_2026-11-03.md) for verification gaps.

## Shared interface motion

The language picker uses the shared dropdown and marks the active language.

Non-homepage shared controls use interface-motion.css, loaded by ThemeProvider. Pointer-opened Dropdown panels and native Modal dialogs progressively enter with 180ms opacity/transform transitions. Shared Button and dashboard sd-button controls use 120ms fine-pointer press feedback; disabled, aria-disabled and busy controls are excluded. Tabs and pagination use brief color feedback without moving content. Keyboard interactions and reduced-motion preferences disable these transitions. Exits remain immediate. No route, table, financial value or informational-card animation is added. Homepage styles remain independent.

Custom feature controls that do not use these classes are not covered. Browser visual validation remains pending; automated component checks do not establish animation smoothness.

Mina requested more visible motion: non-homepage menus/dialogs now enter over 240ms from 16px/0.96 scale. Eligible fine-pointer buttons lift 3px on hover and compress to 0.96 on press, with a subtle shadow. Service detail-link arrows move toward the reading direction. Reduced-motion, disabled/busy exclusions and immediate keyboard behavior remain. These values supersede the earlier subtle settings. Browser visual validation remains pending.

Visual correction - 4 November 2026: removed button lift, added shadows, press compression and diagonal arrow movement at Mina's request. Controls keep their original geometry with brief color transitions. Menus and dialogs use a restrained 6px/180ms entrance without scaling. These values supersede the stronger settings above. Keyboard and reduced-motion transitions remain disabled.


## Navigation placement - 5 November 2026

Authenticated application routes share a top/side navigation shell. The account menu owns the placement, theme and language controls; narrow screens use a Modal drawer. Route metadata determines permitted links; only navigation placement persists in localStorage. Dashboard sections remain contextual navigation. See [implementation and verification limitations](../07-HANDOVER/NAVIGATION_LAYOUT_2026-11-05.md).


### Header language control alignment - 5 November 2026

Header language selectors display the selected language on one line aligned with adjacent actions. Their associated label remains available to screen readers. Account-menu and form labels retain their visible presentation. Header controls use a 44px minimum height and 16px text; the Arabic draft notice remains visible below without changing alignment. Browser visual verification remains pending.

Header language controls now use compact EN / AR labels in a 76px-wide selector with a subtle border and 44px touch target. Language state, persistence and accessible label association are unchanged.

### Homepage header refinement - 5 November 2026

The homepage header uses reduced logo/type size, tighter spacing, quieter dropdown surfaces and a compact account disclosure for workspace/sign-out actions. EN/AR and theme controls remain visible. Existing visitor links and responsive navigation remain available. Uses the existing keyboard/outside-click disclosure behavior; no new dependency. Browser visual verification remains pending.

### Homepage navigation redesign - 5 November 2026

Supersedes the earlier sizing refinement: a raised rounded navigation bar now separates the MIU brand, a softly tinted destination group, and compact utilities. EN/AR stays visible; appearance opens from a settings icon. Below 1180px, a native Modal drawer replaces the navigation row and contains all existing destinations and account actions. The drawer supports Escape, focus containment/restoration and backdrop dismissal through the shared Modal. Both color themes and RTL use semantic tokens and logical spacing. Old homepage header breakpoint overrides were removed. Build and lint passed; route/theme/language rendering checks cover the new controls. Visual browser verification remains pending because Chrome was minimized and the available computer-use interface could not bind to it.


### Shared navigation surfaces (5 November 2026)

In dark mode, a rose drop shadow follows the MIU anniversary artwork wherever the logo appears, including the dashboard export. The sign-up and sign-in primary buttons are full-width crimson with a white arrow and the same 15px corner radius as the Google buttons. Registration checkboxes use pale rose fills and red checkmarks.

The shared public header returns to the top of the viewport as soon as the visitor scrolls upward. It hides while scrolling down beyond the header and stays visible while a menu is open or a header control has visible keyboard focus. Reduced motion and the homepage motion toggle skip the sliding transition.
Routed public pages reuse the homepage floating header, grouped destinations and compact utilities. Signed-in navigation uses matching surfaces and retains role-specific destinations and top/side preference. The application drawer breakpoint is 1280px; public navigation uses 1180px. Each route renders one language control and one theme control.

Marketplace and checkout screens use the shared navigation. Actions specific to
the current record or workflow appear in the page hero or content.


### Homepage hero reference update — 12 November 2026

The current user direction uses warm ivory, white and crimson for the homepage hero, with a stable sans-serif “Your Talent Opens Doors.” headline and a reference-derived MIU miniature building. Live glass cards illustrate a five-step freelance journey. This is scoped to P-01; shared marketplace colors and the original homepage navbar/search controls remain in place. Motion has a complete static fallback and does not capture scrolling. See [Landing Page](../06-MODULES/LANDING_PAGE.md) for behavior, Phase 1 disclosures and verification limits.


The subsequent 12 November user reference corrects the hero palette to neutral rose-white `#f1e7e8`, burgundy `#300510` and MIU red `#b0001e`. This replaces the earlier beige/ivory tint for P-01 only; the original navbar and functional search are preserved.


Latest 12 November refinement: the reference-derived rose image now supplies the hero colors directly; the temporary SVG grading filter is removed. The homepage header adopts separate brand, central glass navigation pill and rounded utility/account controls, using 10px backdrop blur, translucent white rims and an opaque reduced-transparency fallback. All existing navbar labels, destinations and behavior are preserved. The earlier full-width glass navbar shape is superseded on P-01.


Latest user color choice — 12 November 2026: restore the original beige/ivory hero plate and `#faf6f0` backdrop, with warm ivory glass tints. Retain the existing separated glass navbar shape and its complete navigation content. This supersedes the temporary rose-white hero palette.
