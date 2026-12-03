# Color system unification — 2 December 2026

## Profile action follow-up — 3 December 2026

The owner profile's filled action incorrectly used the dark text-accent token,
producing a pale pink fill. It now uses primary brand red with on-primary text.
Both action borders use that red; the outlined action uses readable neutral text
and icons in dark mode. Light styling, dimensions, animation and click behavior
are preserved. The browser regression inspects both computed action styles on
`/profile` in both themes and at desktop/mobile widths. All four browser
presentations passed, and the dark screenshot was inspected. All ten targeted
theme/contrast checks, production build and diff whitespace checks passed.
Browser evidence is in `artifacts/theme-colors/_profile-dark.png` and the
`profile-action-red.log` log.

## Plain black footer — latest direction, 3 December 2026

Both themes now use a flat black footer through the shared footer tokens. Landing,
public and preview footers no longer render the red gradient. Text is off-white,
supporting copy/dividers are gray, and focus is white. Only footer colors change;
all layout, navigation and global theme behavior remain intact. This supersedes
the earlier light/dark footer color treatments below.

## Light footer follow-up — 3 December 2026

The light footer now follows the dark footer's quiet neutral/accent approach:
existing light neutral base, 3% red gradient wash, 20% red edge, and theme-aware
dark text, muted text, dividers and focus. Dedicated footer tokens are shared by
landing, public and preview footers. Dark's existing reduced-red treatment and
all global brand colors, geometry, interactions and routes remain unchanged.
A regression checks footer text and keyboard-focus contrast at both gradient
ends in both themes. All ten targeted theme/contrast checks, production build
and diff whitespace checks passed. Browser visual review and the full suite were
not repeated for this footer color update.

## Footer follow-up — 3 December 2026

Dark footer red is reduced using shared footer-specific accent/border tokens:
14% red on the neutral inverse surface for the background and 40% for its existing
border. The light footer resolves to its previous values; global red, geometry,
text and behavior remain unchanged.

## Timeline badge follow-up

The reported step 02 badge used a primary-to-muted gradient. The dark primary
changed correctly, but its inherited muted stop still mixed in 20% white and
looked lighter/pinker. Dark `--brand-red-muted` now aliases `--brand-red`, fixing
all decorative consumers of this shared fill token. Text accents retain their
separate readable colors; light colors, sizes, layout and motion are unchanged.
A browser regression checks the actual second timeline badge gradient against
the resolved primary red and captures `artifacts/theme-colors/timeline-dark.png`.
Browser verification passed: both gradient stops resolve to `rgb(132, 11, 27)`
(`#840b1b`), and the screenshot confirms the corrected badges. All nine targeted
theme/contrast checks passed, as did lint, production build and whitespace checks.

## Latest direction — match the hero door red

The user replaced the Sign In crop with a 66 × 108 crop of the dark hero door.
That image supersedes the interrupted button-red change. Dark-only brand tokens
now use the door's `#840b1b` red face, `#7b0b18` hover and `#520a12` deep edge.
Other dark shades inherit the shared brand mixes. Light red `#c0001a`, lighter
neutrals, image assets and all geometry, animation and workflows remain unchanged.
All nine targeted theme/contrast tests, ESLint, production build and diff
whitespace checks passed. The browser sweep/full suite was not repeated for
this token-only update.

## Previous direction — red replaces burgundy

Shared brand primitives now use MIU red `#c0001a`, with 90% hover and 85% deep
red blends. An 80% red/white muted mix keeps supporting red readable. Hero bases,
hero gradients, light secondary actions and inverse fills reference the red
family rather than purple/burgundy literals. All nine targeted theme and contrast
checks passed; lint, production build and whitespace validation passed. The full
browser sweep/full suite were not repeated for this token-only correction.
Existing lighter neutral surfaces
and neutral dark controls remain unchanged. This supersedes the earlier shade
choices recorded below; no layout, animation, typography or workflow changed.

## Latest correction — dark red shades restored

At the user's request, the previous dark crimson/coral palette is restored from
shared brand primitives, including hover, deep red, supporting accents, focus and
accent surface/border/canvas blends. The experimental wine overrides and image-icon
filter are removed. The lighter neutrals remain. No layout or workflow changed.
The refinement section below records the earlier, now superseded red adjustment;
its verification figures are historical evidence, not a new run for this correction.
This correction passed all nine targeted theme/contrast tests, ESLint, production
build and diff whitespace checks. The full suite/browser sweep was not repeated.

## Palette refinement follow-up — 2 December 2026

The current follow-up makes the existing shared neutrals brighter and less beige:
canvas `#faf9f7`, subtle surface `#f5f4f2`, fields `#fbfaf9`, with neutral supporting
text/dividers. White card surfaces remain distinct from the warm off-white canvas.
The light-mode brand primitive values and semantic status colors are unchanged.

Dark mode alone overrides brand primitives with muted wine (`#763845` primary,
`#64313c` hover, `#341f26` deep) and desaturated readable accents (`#b9a3aa`).
Tinted surfaces blend in less wine (12%/20%; canvas 4%), and secondary/inverse
surfaces and supporting copy use more neutral values. Pale supporting accents
remain lighter than filled actions for accessibility rather than using dark
burgundy for small text. Existing raster artwork and official brand assets retain
their source colors; no component-specific palette overrides were added.

The shared dashboard icon class also consumes `--theme-icon-filter`: dark uses a
quiet neutral image treatment, while light uses `none`. Existing explicit white
icon variants retain their treatment; logos and artwork are not filtered.

This follow-up edits `frontend/src/theme/theme.css`, the shared dashboard icon
color hook in `features/dashboards/dashboard.css`, theme regression checks, the
existing browser script (optional route selection), the design system and this report. Layout, spacing, sizes,
typography, animation, routing, data and theme-selection behavior are unchanged.
The new regression checks constrain light-neutral channel spread and dark accent
saturation/intensity, while existing text/control/focus contrast tests remain in force.

Follow-up verification:

- All 292 route/section/tab presentations passed at 1440px and 390px in light and
  dark, with zero detected dark white-surface leaks and zero horizontal overflow.
  The final image-icon hook was additionally checked on student/client dashboards
  in both themes and widths (eight presentations).
- Native modal open/close, shared control states, dropdowns and real navigation
  preserving the selected theme passed. Screenshots were visually inspected for
  light onboarding, dark administration, services and the student dashboard.
- All nine targeted theme/contrast/regression tests passed. Text and supporting
  copy retain at least 4.5:1 contrast on the tested principal surfaces; control
  borders/focus retain at least 3:1.
- Full suite: 386 tests, 385 passed, one unchanged pre-existing footer-copy failure.
- ESLint, production build and diff whitespace checks passed; the existing build
  chunk-size advisory remains.

Evidence: ignored `frontend/artifacts/palette-refinement-routes.json`, browser and
full-suite logs with the `palette-refinement-` prefix, plus screenshots/navigation/
component-state evidence in `frontend/artifacts/theme-colors/`. The original
unification limitations below still apply.

The sections below record the original unification and its verification baseline.

## Scope and requirements

Color-only maintenance across the application supports NFR-01–NFR-03 and FR-X02.
Public discovery, student/client workflows, Super Admin and five committee routes
retain their existing access, data and behavior. No requirement is marked complete.
The global/shared UI ownership boundary was checked against Phase 1 work distribution;
no shared data contract, route, business rule or feature workflow was changed.

## Inconsistencies found

- Light mode relied on per-component fallback colors rather than a full semantic palette.
- Student workspace and student profile locally redefined shared brand, neutral and text colors.
- Startup/page loading used a separate light/dark palette.
- Hero/navigation glass had fixed ivory/white tints, while ratings/dividers used fixed grays.
- Status utilities lacked shared theme-aware values; secondary button text depended on a dark-only hover token.
- Overlay scrims and inverse/footer colors were repeated rather than named by purpose.

## Shared system

Light brand primitives remain in `styles/brand-palette.css`, preserving crimson #a00018;
dark refinements are scoped to the shared dark selector in `theme/theme.css`.
`theme/theme.css` supplies both complete semantic palettes. Light uses warm off-white,
white cards, readable warm neutrals and crimson washes; dark retains charcoal and gray
surfaces with readable softer accents. Existing CSS/Tailwind aliases point to these
tokens. Primary, secondary, accent, surfaces, text, borders, state pairs, ratings,
hover/active/focus/disabled colors, inverse surfaces and scrims are reusable.
Local glass effects use the same palette without changing their geometry or motion.
The existing root ThemeProvider preserves selection during route navigation; fresh
loads continue to start light. Tokens load before the startup screen.

Existing fallback literals inside theme-variable declarations are defensive fallbacks,
not independent active palettes. White labels on branded fills, inverse banners,
logo treatments, image assets, masks and decorative artwork retain intentional colors.

## Verification

- Automated browser harness renders every registered route in light and dark at 1440px
  and 390px, with existing mock authentication/providers and route guards. Additional
  cases cover six client dashboard sections and six student profile tabs.
- The route inventory covers public/home/about/how-it-works/policies, discovery,
  project/service details and forms, proposals, orders, checkout/payment views,
  authentication/recovery/onboarding, profiles/reviews/help/support, dashboards,
  administration, all five committee placeholders and recovery/error routes.
- Component showcase checks shared fields, disabled controls, selected tabs, tables,
  badges, toasts and native modal colors, plus hover/focus-visible/active button states.
- Contrast regressions require 4.5:1 for ordinary semantic text and 3:1 for control
  borders/focus on principal surfaces in both themes. Brand label contrast is retained.
- Screenshot review covers public hero, project catalogue, authentication, student
  dashboard and administrative/dialog presentations. Screenshots and computed styles
  are generated under ignored `frontend/artifacts/theme-colors/`.

Final results:

- **Browser:** 292 settled presentations (61 registered routes plus 12 section/tab
  variants, each at two widths in two themes); zero white-surface leaks in dark
  mode and zero horizontal overflow. Shared component states and native modal
  open/Escape-close checks passed in both themes. The public dropdown opens with
  dark tokens, and clicking Browse services preserves the selected dark theme.
- **Contrast:** all eight targeted theme/brand/route regression checks passed.
- **Full suite:** 385 tests executed; 384 passed, one existing footer-copy assertion
  failed (see limitations below).
- **ESLint:** passed. **Production build:** passed with its existing chunk-size
  advisory. **git diff --check:** passed.
- A CSS diff audit found no edits to layout, size, spacing, typography or animation
  declarations. Changes are color/paint declarations, color aliases and documentation.

Reproduce from `frontend/`: `npm.cmd test`, `npm.cmd run lint`, `npm.cmd run build`,
then start the existing Vite server and run
`node scripts/check-theme-colors.mjs "C:/Program Files/Google/Chrome/Application/chrome.exe" http://127.0.0.1:5173`.
The browser script requires local Chrome and saves ignored evidence artifacts; it
adds no package dependencies. `--states-only` repeats component/navigation checks.

## Limitations

The browser harness uses fictional fixtures and includes recovery/eligibility states
where a dynamic record is unavailable or not owned. It verifies styling, not every
transaction workflow or assistive-technology behavior. Committee pages remain their
existing placeholders. Raster artwork is not recolored. Full manual screen-reader,
real-device and every-record/state acceptance are separate checks.
The existing unrelated footer-copy test expects Community Guidelines while the
current UI renders Safety & Trust; it is tracked in KNOWN_ISSUES.md and is unchanged.

## Modified files

- `docs/03-DESIGN/DESIGN_SYSTEM.md`
- `docs/07-HANDOVER/COLOR_SYSTEM_UNIFICATION.md`
- `frontend/index.html`
- `frontend/scripts/check-theme-colors.mjs`
- `frontend/src/components/feedback/page-loading.css`
- `frontend/src/components/navigation/application-navigation.css`
- `frontend/src/components/navigation/applicationHeaderAppearance.css`
- `frontend/src/components/navigation/public-shell.css`
- `frontend/src/components/navigation/publicHeader.css`
- `frontend/src/components/navigation/publicHeaderAppearance.css`
- `frontend/src/components/ui/forms.css`
- `frontend/src/components/ui/foundation.css`
- `frontend/src/components/ui/modal.css`
- `frontend/src/components/ui/navigation-controls.css`
- `frontend/src/features/auth/authForm.css`
- `frontend/src/features/chatbot/chatbot.css`
- `frontend/src/features/checkout/checkout.css`
- `frontend/src/features/dashboards/client/clientDashboard.css`
- `frontend/src/features/dashboards/dashboard.css`
- `frontend/src/features/dashboards/governance/admin.css`
- `frontend/src/features/dashboards/student/studentDashboardPalette.css`
- `frontend/src/features/dashboards/student/studentGlassyDashboard.css`
- `frontend/src/features/help/components/FaqAccordion.jsx`
- `frontend/src/features/orders/order-list.css`
- `frontend/src/features/profiles/ClientProfilePage.jsx`
- `frontend/src/features/profiles/components/UserSummaryCard.jsx`
- `frontend/src/features/profiles/profileSetup.css`
- `frontend/src/features/profiles/profileWork.css`
- `frontend/src/features/profiles/studentProfile.css`
- `frontend/src/features/projects/project-create.css`
- `frontend/src/features/public/categoryCarousel.css`
- `frontend/src/features/public/components/HowItWorksSection.css`
- `frontend/src/features/public/heroScene.css`
- `frontend/src/features/public/homepageTheme.css`
- `frontend/src/features/public/howItWorks.css`
- `frontend/src/features/public/info/public-info.css`
- `frontend/src/features/public/landing.css`
- `frontend/src/features/public/landingEditorial.css`
- `frontend/src/features/public/preview/marketplace-preview.css`
- `frontend/src/features/reviews/components/RatingSummary.jsx`
- `frontend/src/features/reviews/components/ReviewCard.jsx`
- `frontend/src/features/reviews/components/StarRatingInput.jsx`
- `frontend/src/features/services/service-details.css`
- `frontend/src/features/services/services-catalogue.css`
- `frontend/src/index.css`
- `frontend/src/styles/brand-palette.css`
- `frontend/src/styles/premium-theme.css`
- `frontend/src/tests/helpers/themeColors.js`
- `frontend/src/tests/marketplaceContrast.test.js`
- `frontend/src/theme/theme.css`
- `frontend/src/theme/theme.test.js`
