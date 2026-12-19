
---
title: AI Features
type: module
status: planned
tags: [MIU, AI, matching, chatbot]
---

# AI Features

## Phase 2 Groq integration — current

Current UI direction removes the separate chat text-sharing checkbox. The
existing compact footer discloses that Send shares text with Groq; sending is
the explicit action. The backend acknowledgement field is preserved. While a
request is pending, a visible assistant bubble/spinner appears in the scrollable
transcript and is scrolled into view; it disappears on success/failure/cancel.
Reduced-motion users receive a static icon. No page layout/CSS file was changed.
Validation: 19/19 assistant/model/transport tests, frontend lint and production
build passed (existing bundle-size advisory). An isolated browser preview with
delayed fictional replies verified no checkbox, visible/scrolled pending bubble,
cleanup after success/failure, retained failed draft and 390px layout without
horizontal overflow. No database writes or external Groq calls were needed.

The user selected Groq for the existing chatbot and message translation.
Server-only Chat Completions integration, sharing consent, recoverable failures,
bounded context and shared request budgets are implemented. Actual inference
is disabled without a configured user key/model; canned FAQs remain available.
Translation rechecks order ownership and preserves original messages. No tools,
private account context or automated account/verification/payment actions are
available. See [Groq setup](../05-DEVELOPMENT/GROQ_SETUP.md) and
[executed validation](../07-HANDOVER/MEMBER1_PROVIDERS_AND_POLICY.md).

## 1. Purpose

Describe planned AI-assisted platform capabilities and related human oversight.

AI features are intended to assist users and administrative reviewers, not eliminate accountability.

**SRS references:** FR-S04, FR-S15, FR-C07, FR-C16, FR-AQ02–FR-AQ05, NFR-11, NFR-12.

## 2. Planned AI Capabilities

### 2.1 Identity Verification Assistance

Potential capabilities:
- Document recognition
- Live-face comparison
- Liveness analysis
- Verification status assistance

Human review remains available through the Verification Committee.

See [Verification](VERIFICATION.md).

### 2.2 Skills Matching

Recommend suitable:
- Projects to students
- Freelancers to clients
- Services to clients

Potential matching inputs:
- Skills
- Project requirements
- Service categories
- Profile information
- Availability

Recommendation methods, scoring, and fairness evaluation require later design.

### 2.3 AI Chatbot

19 November 2026: Frequently asked questions now appears inside the header's three-dot Quick Actions menu, with a question-mark icon. Its keyboard-accessible disclosure expands the same six public FAQs. The composer no longer has a separate question-mark button and uses the freed space for the message field. The menu scrolls within the viewport when expanded. Automated model/render checks cover FAQ placement and canned replies; browser interaction and visual acceptance remain pending.

Hover refinement — 19 November 2026: mouse hover opens the FAQ disclosure and leaving closes it unless keyboard focus remains inside. Native click/touch and keyboard activation remain available. The action menu hides its scrollbar while retaining scrolling for short viewports. Each action and FAQ receives a red edge light and subtle tint on hover or keyboard focus, following the reading direction. Browser hover, touch and visual acceptance remain pending.
Clicking outside the widget minimizes it and preserves the current conversation and draft.
Choosing a question adds it and its canned reply to the conversation, with links
to the relevant public pages, including Terms, Privacy and role selection.
Suggested questions, replies and link labels follow the current interface language.

#### Approved compact messenger and public guidance — 3 November 2026

Current team direction explicitly makes the assistant available before sign-in or
registration. This supersedes the authenticated-only launcher descriptions below
for the assistant only; private messages, account operations and marketplace role
guards retain their existing restrictions. It supports public discovery (FR-V01),
assistant guidance (FR-S15/FR-C16, P-20), and NFR-02/NFR-03 accessibility/responsiveness.
The SRS baseline is not silently marked complete or rewritten by this visual demo.

The approved design uses a 360×480px panel bounded by the viewport, a burgundy
globe-pattern header, the existing transparent robot, a short welcome bubble, four
starter buttons, one composer and a visible simulation disclosure. About the
platform, How it works, Find work and Hire talent produce deterministic explanations
of the two marketplace paths and links to existing public pages. Starter buttons
are shown in the initial conversation only. Reply links are restricted to the
feature's explicit public-destination allowlist. The assistant cannot access
account records, submit proposals, order services, verify identities or move funds.

A single live mascot moves from the launcher into the header on pointer opening,
and back on minimize. A FLIP transform animation lasts 650ms, reads its current
position before replacement to support interruption, and is cancelled on resize
or reduced-motion changes. Keyboard activation and reduced-motion preferences
place it immediately. The launcher becomes a 48px burgundy circle with an X.
Closed-state wave, eye and float behavior is retained. The short-height layout
uses a compact header so messages and input remain accessible.

The three-dot disclosure reuses shared Dropdown, including outside dismissal,
Tab navigation and Escape handling. Its actions are Minimize chat (preserves
conversation), Collapse/Expand view (350px compact panel with smaller header), and
New conversation (resets messages/draft/error/IDs while staying open). Focus returns
to the launcher on minimize and to the composer on opening/new conversation.
The composer validates blank/overlong messages and renders escaped text. Memory-only
guest conversations work without credentials. Crossing between a guest and an active
account, signing out, expiry or changing accounts clears prior conversation text;
no storage, backend or AI service is introduced. New strings include draft Arabic
translations and retain existing language and theme handling.

Validation: all 343 frontend tests passed, including 16 assistant model/render
tests; lint and production build passed with the existing bundle-size advisory.
Chrome screenshots confirmed guest visibility and full/compact presentations.
Complete keyboard, screen-reader, real-mobile and animation smoothness acceptance
remains pending; native browser input was interrupted by user activity and a
minimized/occluded window. Static/render checks do not establish those results.

The following sections describe previous iterations where they conflict with
this approved update.

#### Character launcher update — 3 November 2026

For FR-S15/FR-C16 and P-20, the authenticated launcher now displays a complete
transparent character rather than a circular cropped portrait. The panel header
and message portraits retain the original JPG. Feature-local `AssistantCharacter`
clips a locally bundled raster into body, waving-arm and eye layers; it does not
introduce Three.js, a 3D model, runtime image generation or another dependency.
The greeting wave runs after the image loads, per account/mount, and replays on
fine-pointer hover. Two blinks
per 4.8-second cycle repeat three times, then stop to avoid perpetual idle motion.
The launcher is 120×104px on desktop and 100×86px on mobile, with a smaller
76×66px presentation when the panel is open (short-height layouts retain 64×55px).
Fine-pointer hover produces a gentle float up to 7px over 3.6 seconds and moves
the eye layer slightly toward the pointer. Web Animations API reads the current
rendered float transform before cancelling/replacing motion, preserving position
on rapid hover changes. Pointer leave/cancel returns to rest over 800ms instead
of removing an infinite CSS animation and snapping back. The hand wave lasts
2.6 seconds with wider +23°/−18° travel; HTML Image preloading starts the initial
greeting reliably after loading, including cached images. Animation references
and the reduced-motion listener are cleaned up on unmount. Opening the panel
cancels hover motion, pauses idle character animations and uses a smaller launcher; reduced-motion preferences
disable movement. Clicking or keyboard-activating the character retains the existing
open/minimize, focus and Escape behavior. Session access and canned guidance stay
unchanged. Viewport sizing reserves space for the launcher and panel.

The built-in image-generation tool produced
`frontend/src/features/chatbot/assets/miu-assistant-cutout.png` from the supplied
JPG. Prompt: extract the exact MIU robot on a transparent background, preserve its
pose, raised hand, red globe, white grid, LED face, graduation cap, MIU scarf and
tablet; remove the cream background and floor shadow, keep complete edges and
padding, and avoid redesign or added text. This is an edited raster asset, not a
claim of pixel-identical extraction or true 3D. Browser visual, real-device,
keyboard and animation smoothness acceptance remains pending: the in-app browser
timed out connecting to localhost, and native Chrome control stopped because the
automation tool could not confidently determine the browser URL.

The wave uses the same SVG outline for the animated arm layer and its cutout from the static body. The outline includes the full outer finger so it follows the hand through the wave.

Validation: all 13 chatbot model/render tests passed; frontend lint and production
build passed (the existing application chunk-size warning remains). Feature lint,
formatting and diff whitespace checks also passed. The earlier circular-launcher
description below is historical and is superseded by this update.

#### Phase 1 authenticated widget — 24 October 2026

`frontend/src/features/chatbot/ChatbotWidget.jsx` is mounted once alongside
`AppRouter` inside the existing `AuthProvider` in `src/App.jsx`. It uses
`useAuth()` and the existing `isActiveUser` helper. Only active authenticated
accounts with recognized roles see it, including pending-verification accounts.
It spans public, authentication, application, administration and standalone
marketplace layouts without adding routes, providers or changing access guards.

The floating launcher opens a nonmodal panel and minimizes/reopens it. A welcome
message, five suggested questions and a visible notice explain that responses
are simulated predefined guidance, not a real AI service. The panel reuses shared
Button, Input and Card components. Keyboard focus moves to the input on open and
returns to the launcher on minimize/Escape. A polite conversation log announces
new messages; replies do not repeatedly move keyboard focus.

Visual redesign (24 October 2026, ELECTRA reference layout): the existing widget
uses light white/blush surfaces, deep maroon `#800020` accents and MIU Assistant
branding. Its launcher is a circular mascot-only button with an accessible name
and tooltip. The header includes the mascot, title, an X minimize control and a
status dot explicitly labeled "Ready to help · Simulated"; it does not claim a
live agent. No timestamps are invented. The simulation note remains above the
transcript. Assistant/user bubbles are differentiated, with structured icon
compact action buttons directly above a horizontal input/send bar. The quick-start
section uses smaller padding and 40px inline-icon buttons, giving the message stream
more room. Assistant messages stay white; user bubbles and the launcher retain maroon.
The supplied original JPG lives in `features/chatbot/assets/miu-assistant-character.jpg`
and is reused in the launcher, header and assistant-message portraits with
empty alternative text because their neighboring controls/text name the assistant.
The asset is bundled locally; no generated-image service or runtime image URL is used.
Shared Button/Input/Card APIs, session reconciliation, matching and conversation
behavior are unchanged. The panel is up to 490px wide and 780px tall within the
available viewport. A five-row grid uses `minmax(0, 1fr)` for the message stream;
only that stream scrolls vertically, fixing the nested panel/transcript scrollbars.
Quick actions use three columns, or two at very narrow widths. Short viewports
use a horizontal action strip to retain space for messages and input. Dynamic
viewport units, safe-area spacing and 16px mobile inputs support small screens.
Opening/closing and button transitions are
disabled under reduced-motion preferences. Browser visual, mobile keyboard,
focus and screen-reader checks still need separate acceptance.

Earlier redesign validation: all 13 chatbot tests and all 257 frontend tests passed;
lint, build and feature formatting checks passed. The build retains Vite's
JavaScript chunk-size warning (601.48 kB uncompressed). The in-app browser
timed out connecting to the local Vite preview, so no screenshot-based visual,
keyboard, mobile-keyboard or screen-reader acceptance is claimed for this update.

ELECTRA-layout validation: 13 chatbot tests and all 257 frontend tests passed;
lint, build, formatting and diff checks passed. Vite still reports the JavaScript
chunk-size warning (602.01 kB uncompressed) and a build-plugin timing advisory.
Live browser visual and keyboard acceptance of the new layout remains pending.

`chatbotModel.js` matches case-insensitive whole words/phrases against ordered topics:
verification/account access, proposals, services/orders, projects, then general
navigation/help. Sign-in and log-in phrases select account-access guidance.
Projects require explicit project/job wording or the phrase "find work"/"finding
work"; generic "work" and "browse" alone do not match. The first matching topic
wins; messages without a supported match receive a
fixed fallback listing supported topics. Blank input is rejected, and messages
are limited to 500 characters including surrounding whitespace before trimming.
User text is rendered through React text nodes. The assistant never reads account
records or identity evidence, performs actions, reports account-specific outcomes,
or claims to send support requests. It creates no links to unconnected support
destinations. Human support/escalation integration remains planned.

Conversation, draft and open state live only in widget memory. Minimize and route
changes preserve them. Session reconciliation runs before rendering: logout,
expiry, inactive/invalid accounts or a changed account ID discard all prior text
and return the panel to its initial minimized state. Refresh clears everything.
No storage, cookies, network calls, backend, real inference or new dependencies
are introduced. Users are asked to use fictional, non-sensitive details only.

Feature-local model and Vite SSR tests cover deterministic matching, fallback,
input boundaries, immutable message pairs, session cleanup, role visibility,
escaped text, accessible markup and one App-level widget across layouts. These
do not establish live browser focus, screen-reader or mobile visual acceptance.
Run `npm.cmd test`, `npm.cmd run lint` and `npm.cmd run build` from `frontend/`.
This simulation supports FR-S15/FR-C16 and P-20; it does not complete production
AI, translation, messaging, quality-review or escalation requirements.

Verification on 24 October 2026: `npm.cmd test` passed all 253 tests (including
9 chatbot tests), `npm.cmd run lint` passed, and `npm.cmd run build` passed with
Vite's bundle-size warning (JavaScript chunk above 500 kB). Feature/App formatting
and `git diff --check` also passed. Live browser interactions, keyboard focus,
screen-reader announcements and mobile visual acceptance were not performed.

The chatbot should help users:
- Navigate the platform
- Understand proposals
- Understand services and orders
- Find relevant help information
- Understand verification steps
- Find support channels

The chatbot should not invent verified financial or account decisions.

### 2.4 Comment Moderation Assistance

AI may flag potentially problematic:
- Comments
- Reviews
- Marketplace text
- Reported content

Human reviewers should be able to inspect and override AI-assisted flags.

### 2.5 Translation Assistance

Planned translation may cover:
- Interface text
- Messages where supported
- User guidance

When message translation is provided, the original text should remain accessible.

### 2.6 AI Quality Monitoring

The AI and Quality Committee reviews:
- Recommendation issues
- Chatbot failures
- User feedback
- Moderation false positives
- Moderation false negatives
- Error reports
- Service incidents

## 3. Phase 1 Mock Implementation

Demonstrate AI-related experiences using:
- Predefined suggestions
- Mock matching scores
- Canned chatbot responses
- Sample moderation flags
- Fake verification outcomes
- Mock AI quality reports

Do not send real identity documents to unapproved AI services.

## 4. Transparency Rules

### Phase 1 skills-matching demonstration — 24 October 2026

> Phase 2 (19 December 2026): `/recommendations` now uses the backend's rule-based matching (`GET /matching/*`); see [Freelancer Discovery](FREELANCER_DISCOVERY.md). It is still not AI.

`/recommendations` is a public, opt-in demonstration for FR-S04 and FR-C07. Visitors choose projects, services or student service providers, plus skills and/or a category. No choices are inferred from the current account. Until a choice is made, the screen gives guidance rather than presenting invented personalized results.

The local deterministic model counts unique selected skill tags shared by each listing. Category is a strict filter; if skills are selected, at least one must overlap. Only open projects and published services are considered. Results sort by shared selected-skill count, then title/name and stable ID. Category-only matches are alphabetical. No confidence percentage, qualification score or success probability is displayed; price does not affect ranking. Each card explains its matched tags/category and identifies partial overlap.

Providers are matched through their best single published service, with that service's description, price and registered detail link. Tags across unrelated services are not combined. Full profiles, availability and reputation remain dependent on Member 5 identity alignment, as documented in [Freelancer Discovery](FREELANCER_DISCOVERY.md). These results do not certify skills or complete FR-C06.

The page observes the existing in-memory project and service stores. Closing/accepting a project or pausing a service removes it from eligible results. Refresh clears demo state. The model reads public listing fields and public provider identity only; it does not use identity evidence, credentials, private profiles, messages, order history or review data.

Helpful/Not relevant buttons record reversible card-local feedback only. The interface explicitly states that feedback is not sent or used for training; it resets on changed matching inputs/results or navigation. No production feedback service, committee escalation endpoint or learning model is claimed. Visitors can browse all catalogues independently, inspect original listings and make their own decisions. Suggestions never apply, order, pay, enforce access or modify marketplace records.

Shared form, card and feedback-state components support labeled choices and loading/error/empty presentations. Automated model tests cover visibility, overlap reasons, sorting, same-service provider matching, invalid preferences, missing prices and live project lifecycle data. Static rendering checks cover routing, one public shell, disclosure, escaping, result-card reasons and recovery states. Interactive browser, mobile, keyboard and screen-reader acceptance remains deferred at Mina's request. Production matching methodology, fairness assessment and human escalation remain planned; this demonstration does not establish production compliance with NFR-11/NFR-12.

- Label AI-assisted information.
- Explain when results are simulated.
- Provide feedback options.
- Do not silently enforce consequential decisions.
- Provide human review or escalation.
- Record relevant review outcomes.

## 5. Privacy Requirements

- Limit collected information.
- Avoid unnecessary sensitive inputs.
- Do not expose identity evidence publicly.
- Do not retain data without an approved basis.
- Avoid exposing private user messages to unrelated roles.

## 6. Future Quality Evaluation

Before production use, evaluate:
- Accuracy
- False positives
- False negatives
- Fairness
- User experience
- Reliability
- Security
- Privacy compliance
- Failure handling

## 7. Open Decisions

- AI providers and models
- Matching methodology
- Supported languages
- Moderation policy
- Verification thresholds
- Human review thresholds
- Feedback retention
- Quality metrics
- Provider costs

## Related Documents

- [Verification](VERIFICATION.md)
- [Admin and Committees](ADMIN_AND_COMMITTEES.md)
- [SRS](../01-PROJECT/SRS.md)
