# Member 4 — Public Help Center API (M4-01)

Requirements: FR-V01, FR-V05. Assignment: [Phase 2 work distribution](../05-DEVELOPMENT/PHASE2_WORK_DISTRIBUTION.md), Member 4.

**Current maintainer (25 December 2026):** Mina Samaan Zakaria. Sama Mohamed delivered the original Help Center implementation. Mina owns ongoing maintenance, review follow-up and outstanding Member 4 work. Member 3 remains the endpoint reviewer.
Serve the existing approved Help Center articles through `GET /api/v1/help/articles`, connect the Help Center screens, and handle an empty list. No database tables, accounts or editing tools.

## Endpoint

`GET /api/v1/help/articles?lang=en|ar` — public, no session, read-only.

| Query | Behaviour |
| --- | --- |
| `lang` omitted | English (the approved source). |
| `lang=en` or `lang=ar` | That language. Surrounding spaces are ignored. |
| anything else (`fr`, `EN`, empty, repeated `lang`) | `400 VALIDATION_ERROR` with detail `{ "field": "lang", "message": "Use en or ar." }` (or `"Provide one language code."` when repeated). |
| other parameters (`page`, …) | Ignored. Every article is returned; pagination is still an open team decision. |

`Accept-Language` and authorization headers do not change the result. The response sets `Content-Language` to the selected language.

```json
{
  "data": {
    "language": "ar",
    "direction": "rtl",
    "translationStatus": "draft",
    "categories": [{ "id": "payments", "label": "…", "description": "…" }],
    "articles": [{
      "id": "help_article_egp_payments", "slug": "egp-payments-overview", "categoryId": "payments",
      "title": "…", "summary": "…", "body": ["…", null], "tags": ["payments", "egp"]
    }]
  }
}
```

An empty catalogue is a `200` with empty `categories` and `articles` lists.

## Content rules

- **Static catalogue.** Five articles and their categories live in `backend/src/modules/help/articles.js` and `categories.js`, taken from the Phase 1 fixtures. They are checked once when the module loads (`validateCatalogue.js`); a broken entry stops the server at startup instead of failing visitors' requests.
- **One record per article.** English and Arabic are fields of the same record, so ids, slugs, categories and tag tokens are identical in both languages.
- **Arabic is a draft.** English is `approved`; Arabic is `draft` (assistant-authored, awaiting team review, OD-12 open). A missing Arabic string is `null` and is never replaced by English.
- **Public fields only.** FAQ and support-ticket fields are not part of this response; FAQs stay in the frontend fixture and tickets belong to Member 3.

## Code

| Backend (`backend/src/modules/help/`) | Purpose |
| --- | --- |
| `contentStatus.js`, `articles.js`, `categories.js` | The bilingual catalogue and translation status. |
| `validateCatalogue.js` | Startup check of the catalogue. |
| `help.service.js` | Parses `lang` and returns the catalogue in one language. The catalogue is injected, so tests can serve an empty list. |
| `help.routes.js`, `index.js` | The route and the module's `{ service, router }`, mounted from `src/routes.js` like every other module. |

| Frontend (`frontend/src/features/help/`) | Purpose |
| --- | --- |
| `api/getHelpArticles.js` | Calls the endpoint. Rejects an unsupported language before sending; passes through the server's error code; hides non-JSON error pages; distinguishes network, HTTP and malformed responses; keeps only public fields. A cancelled request rejects with `AbortError`. Never falls back to fixtures. |
| `useHelpArticles.js` | Loads the catalogue for the selected language. A language change or **Try again** aborts the previous request; each result is tagged with the request it answers, so a stale or other-language result is never shown. |
| `filterHelpArticles.js`, `helpCopy.js` | Search and lookup over the loaded catalogue (never ids or slugs); empty-state kind, tag labels and English/Arabic result counts. |
| `HelpCenterPage.jsx`, `HelpArticlePage.jsx` | Loading, error with retry, empty catalogue, search and category filters, and the article page with `dir` from the response. |

In development the Vite `/api` proxy (in `vite.config.js`, shared with the rest of the app) forwards requests to the backend on port 3099. A deployed frontend needs its own route to the API.

## Tests

- Backend: `tests/help-articles.api.test.js` (English default, Arabic, null for missing Arabic, public access, invalid language, empty list, public fields only, other paths) and `tests/help-articles.catalog.test.js` (catalogue integrity, no database access).
- Frontend: `src/features/help/__tests__/` — the client, the hook's request rules, filtering, copy, and server-rendered pages in English and Arabic.

The page tests render static markup, so they do not click **Try again**, filters or the language control. Those were checked by hand in the browser before the cleanup described below. The cleanup changed the pages' code layout but not their markup or behaviour, and the page tests still pass unchanged; a quick browser check of search, filters, retry and the language switch is still worth doing before merging.

## Open points

- `GET /api/v1/help/articles` is not yet in [API Contracts](API_CONTRACTS.md); Member 3 reviews this endpoint.
- Pagination, rate limiting and the shared validation message are open team decisions.
- Arabic wording is unapproved (OD-12). The page does not show the translation status.
- Category descriptions are returned but not displayed.
- Each Help screen fetches the list itself; there is no shared cache.

## Cleanup (Mina, after the first submission)

The first version met the assignment and its tests passed. The cleanup kept the behaviour and the catalogue, and removed duplication:

- Catalogue data was rewritten compactly (text unchanged, checked by the drift test); unused lookups, tag-label tables and the per-field `arStatus` flag were removed.
- The per-request mapper (`mapHelpResponse.js`) and HTTP helper (`help.http.js`) re-validated a catalogue already checked at startup and parsed the language twice; they were replaced by `help.service.js`. A broken catalogue can no longer be reported to visitors as their own `400`.
- The module now exports `{ service, router }` like the other modules.
- The frontend client no longer re-validates every field of our own server's response.
- Frontend helpers and pages lost their long comment blocks and duplicated logic; the overlapping tests were merged into table-driven cases. Backend help code went from about 1,300 to 220 lines and its tests from about 1,600 to 190.
- The hook no longer sets state synchronously inside its effect (`react-hooks/set-state-in-effect` lint error).
- The duplicate `/api` proxy in `vite.config.js`, which conflicted with `main`, was removed.
- The architecture, handover and verification notes were merged into this document.
