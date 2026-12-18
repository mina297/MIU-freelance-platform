# Member 4 — Public Help API and architecture

This document describes the implemented M4-01 Help Center on `m4/public-help`. It records how the static catalogue, the public Express route, and the existing React screens fit together.

It does not replace [API Contracts](API_CONTRACTS.md). That file remains a proposed convention and still says its endpoints are not implemented. It does not close OD-12, and it does not mark Arabic copy as an approved university translation. Browser checks and test counts are in [M4 public help verification](../07-HANDOVER/M4_PUBLIC_HELP_VERIFICATION.md).

Requirements that this work serves are FR-V01 (a visitor can read public information without an account) and FR-V05 (language and direction). The Phase 2 assignment is in [Phase 2 work distribution](../05-DEVELOPMENT/PHASE2_WORK_DISTRIBUTION.md): serve the existing Help Center through `GET /api/v1/help/articles`, connect the existing list, and handle an empty response. No database table and no editing tool are part of that assignment.

## Scope and responsibilities

Member 4 owns the public article list. Member 3 owns ticket submission and staff tools. Member 1 owns accounts, sessions, and the shared application shell that this route is mounted into.

| Area | Member 4 | Left with its current owner |
| --- | --- | --- |
| Article source | Five static articles, stable IDs, English source text, and the existing Arabic draft | Phase 1 FAQ fixture and support form |
| HTTP | `GET /api/v1/help/articles` | Health check, taxonomy, authentication, and other modules |
| Screens | `/help` and `/help/:articleSlug` read the API | `/support/contact` and ticket storage |
| Language | `lang=en` or `lang=ar` on that one route | Shared language provider and dictionary chrome |
| Persistence | None. The catalogue is source code | PostgreSQL and Prisma, used by other modules |

The public response does not include ticket ids, FAQ entries, account records, or payment credentials.

## Backend architecture

The Help module lives in `backend/src/modules/help/`. Loading `index.js` runs `validateHelpCatalogue()` on the approved source. That check confirms the five-article catalogue. It does not run again for a public response, so an injected empty list can still succeed.

```text
backend/src/app.js
  express.json()
  /api/v1  ->  backend/src/routes.js
                 GET /health
                 taxonomy router
                 /help  ->  help.routes.js  GET /articles
  notFoundHandler
  errorHandler
```

| File | Responsibility |
| --- | --- |
| `contentStatus.js` | Languages `en` and `ar`, direction, and translation status. `localizedText` stores English and an Arabic draft or `null`. |
| `categories.js` | Five category IDs. Labels have an Arabic draft. Descriptions do not, so Arabic descriptions stay `null`. |
| `articles.js` | Five articles, slugs, category IDs, paragraph lists, and tag tokens. `HELP_TAG_LABELS` stays in this module and is not sent on the wire. |
| `validateCatalogue.js` | Source-catalogue check used when the barrel loads and in tests. An empty snapshot fails this check. An empty HTTP list does not go through it. |
| `mapHelpResponse.js` | Copies one language into the public shape. Drops FAQ and ticket fields. Copies tag tokens into a new array. |
| `help.http.js` | Reads `lang`. Sends `{ data }` and `Content-Language` on success. Does not write the error JSON itself. |
| `help.routes.js` | `createHelpRouter()`. Turns language and mapping failures into `AppError`. |
| `index.js` | Re-exports the catalogue and the lookup helpers. Does not export the router, so the barrel stays free of Express. |

`getHelpCategoryById`, `getHelpArticleById`, and `getHelpArticleBySlug` compare the stored id or slug exactly. An unknown value returns `null`. They do not select a language. Both languages stay on the same record.

Loading the barrel runs `validateHelpCatalogue()` on that source. The check requires English `approved` and Arabic `draft`, both language codes, five categories, and one article per entry in `HELP_ARTICLE_IDS`, in that order.

Duplicate category ids, article ids, or slugs fail the load. An article whose `categoryId` is not in the category list fails the load. An empty id list fails this check. A later HTTP response is not passed through it.

Titles, summaries, paragraphs, category labels, and tag labels must keep an Arabic draft. Category descriptions may be `arStatus: "missing"` with `ar: null`. Every tag token must exist on `HELP_TAG_LABELS`.

`createHelpRouter()` uses `??`. An omitted option, or an option set to `null`, serves the approved collection. An empty array is kept and becomes a successful public list. Those arrays are mapped for that router only. They do not replace the source files.

```javascript
// Omitted options. The mounted application serves the five approved articles.
const router = createHelpRouter();

// Empty arrays are a successful public list. Null would fall back to the source.
const emptyRouter = createHelpRouter({
  articles: [],
  categories: [],
});
```

`mapCatalogue` can be replaced in a test when the mapper must throw. A `HelpCatalogueMappingError` becomes HTTP 400. Any other throw is passed to the shared handler.

The route always passes both arrays into the mapper. Omitting `collections` is only for a direct call to `mapHelpCatalogue`, which then reads the approved source.

## Frontend architecture

Article screens live in `frontend/src/features/help/`. Support components in the same folder are unchanged Member 3 surface area and are not called by the article client.

| File | Responsibility |
| --- | --- |
| `api/getHelpArticles.js` | Anonymous `GET`. Builds the URL before `fetch`. Unwraps `{ data }` and drops every field that is not in the public catalogue. |
| `useHelpArticles.js` | Loads the language from `useLanguage()`. Cancels the previous request. Drops a stale catalogue. Exposes `retry`. |
| `filterHelpArticles.js` | Category and search on the catalogue already loaded. Exact slug and category lookup. No second request. |
| `helpCopy.js` | Empty-list kind, tag display label, and pluralized counts. Does not rewrite API text. |
| `HelpCenterPage.jsx` | `/help`. Search, category chips, article buttons, FAQ accordion, and the result count. |
| `HelpArticlePage.jsx` | `/help/:articleSlug`. Finds one article in the loaded list, or shows the dictionary not-found heading after the list is ready. |
| `helpMessages.js` | Arabic drafts for the old fixture sentences, some tag tokens, and the loading, empty, and error sentences. Other tag tokens live in the shared dictionaries. The API does not read this file. |
| `Member5Routes.jsx` | `HelpCenterRoute` navigates to `/help/${slug}` and `/support/contact`. `HelpArticleRoute` reads `articleSlug`. |

Article buttons call `onOpenArticle(slug)`. They are not links. The route then renders `HelpArticlePage` with that slug. Changing the slug does not start another request. The page searches the catalogue it already loaded for the current language.

The article page decides in this order: loading, then error, then a missing slug, then the article. A language change therefore shows loading rather than “Article not found”. The not-found panel is a missing slug in a ready catalogue. It is not the empty-catalogue sentence and not `EmptyState`.

`HelpArticlesError` carries `code`, `message`, `status`, and `details`. `status` is `null` when no HTTP response arrived. The pages do not read `error`. They render one dictionary sentence for every failure.

`requestState` on either page replaces the live hook. Tests use it to render a settled catalogue. The public routes leave it unset, so the hook runs.

The list page and the article page each call `useHelpArticles()`. There is no shared client cache. Opening an article starts its own request for the same language.

Chrome such as “Help Center”, “Try again”, and “Read article →” comes from `t()`. Article titles, summaries, bodies, and category labels are rendered as the API sent them. FAQ questions still come from `searchHelpContent` in `frontend/src/data/fixtures/help.js` and still pass through `t()`.

## Request and response flow

During `npm run dev`, Vite proxies `/api` to `http://localhost:3099`. That proxy is `server.proxy` only. Preview and a production build do not forward `/api`. The backend listens on `process.env.PORT` or 3099.

```mermaid
sequenceDiagram
  participant Page as Help page
  participant Hook as useHelpArticles
  participant Client as getHelpArticles
  participant API as GET /help/articles

  Page->>Hook: language or retry
  Hook->>Page: loading, catalogue null
  Hook->>Client: language and AbortSignal
  alt Language and address are usable
    Client->>API: GET, Accept application/json
    alt lang is en, ar, or omitted
      API-->>Client: 200, data, Content-Language
      Client->>Client: readCatalogue
      Hook->>Page: ready
      Page->>Page: filter or find the slug locally
    else lang is rejected or the method is not GET
      API-->>Client: 400 or 404 error envelope
      Hook->>Page: error, catalogue null
    end
  else Signal already aborted
    Client-->>Hook: AbortError
    Hook->>Hook: settle returns null
  end
```

The steps below are the same path, including the checks the diagram does not fit.

1. The hook clears the previous catalogue and calls `getHelpArticles` with the provider language and a new `AbortSignal`.
2. The client trims `language`. Only `en` and `ar` are sent. Any other supplied value throws `VALIDATION_ERROR` and does not call `fetch`.

   An omitted language omits the query. A `baseUrl` that is not a string throws before `fetch` as well, with the message “Help Center article address is not valid.”
3. `fetch` uses `GET` and `Accept: application/json`. There is no `Authorization` header and no body. The dev proxy forwards that path to port 3099. `changeOrigin` is true.
4. `parseHelpLanguage` reads `req.query.lang`. A failure calls `next` with `AppError` 400. The shared handler writes the error JSON. `Content-Language` is not set.
5. `mapHelpCatalogue` copies one language. `sendHelpSuccess` sets `Content-Language` from `data.language` and responds with HTTP 200 and `{ data }`.
6. The client reads the body as text. An empty body becomes `null`. A successful body that is not JSON is `MALFORMED_RESPONSE` and keeps the HTTP status.

   An error body that is not JSON becomes `null`. The client then uses the fixed `HTTP_ERROR` message so the response text is not shown.
7. A complete `{ error: { code, message, details } }` envelope is copied onto `HelpArticlesError`. `readCatalogue` then checks the success shape described under validation. Extra properties are dropped. Tag tokens are copied into a new array.
8. `settleHelpArticles` stores `ready` or `error`. The list page filters that catalogue in memory. The article page calls `findHelpArticleBySlug` on the same list.

A language change aborts the in-flight request, clears the catalogue, and asks again. Search text and the selected category stay in React state. They are not query parameters. Filtering does not send another request.

## Public endpoint and query parameters

```text
GET /api/v1/help/articles
GET /api/v1/help/articles?lang=en
GET /api/v1/help/articles?lang=ar
```

The only supported query parameter is `lang`.

| Input | Result |
| --- | --- |
| `lang` omitted | English |
| `lang=en` or `lang=ar` | That language |
| Surrounding spaces, such as `lang=%20en%20` | Trimmed, then accepted |
| `lang=fr`, `lang=EN`, `lang=`, or a non-string | HTTP 400 |
| `lang` repeated, such as `lang=en&lang=ar` | HTTP 400 |
| `page` or any other query field | Ignored. The full list is still returned |
| `Accept-Language` | Ignored. A present `lang` query wins |

The client sends `Accept: application/json` and does not send `Authorization`. There is no request body.

`GET /api/v1/help` and `POST /api/v1/help/articles` are not Help Center operations. They fall through to the shared not-found handler. There is no custom 405.

## Default language

The server treats a missing `lang` as English. `resolveHelpLanguage(undefined)` returns `"en"`. A present value must already be the exact code `"en"` or `"ar"`. The mapper does not trim and does not treat `null`, `""`, or `"EN"` as English.

Three functions see the language, and they do not trim at the same step.

| Step | Trims | Missing value | Rejects |
| --- | --- | --- | --- |
| `getHelpArticles` `selectedLanguage` | Yes | Omits the query | Before `fetch`, including a non-string |
| `parseHelpLanguage` | Yes, after confirming the value is one string | Leaves language undefined for the mapper | Arrays, non-strings, and any string other than `en` or `ar` after trim |
| `resolveHelpLanguage` | No | Returns `en` | Anything present other than the exact codes |

`Accept-Language` is not one of those steps. A request with `Accept-Language: ar` and no `lang` is English. A request with `Accept-Language: en` and `lang=ar` is Arabic. The header does not change `Content-Language`.

The browser client matches the query rule. `getHelpArticles()` with no `language` builds a URL with no query. `useHelpArticles()` always passes the provider language, so a visitor who has selected Arabic sends `?lang=ar`. The provider’s first-visit default remains English unless `miu.language` is already `ar`, as described in [Localization](../03-DESIGN/LOCALIZATION.md).

`HELP_LANGUAGES` lists `en` first. Direction is stored beside the language: `ltr` for English and `rtl` for Arabic. Callers must not infer direction from the characters.

`translationStatus` is stored once per language, not on each article. English stays `approved`. Arabic stays `draft` even when every sentence has a draft.

`localizedText` rejects a blank string, so a missing translation cannot be stored as `""`. `readLocalizedText` returns `field.ar`, which is `null` when no draft exists. It throws for any language other than `en` or `ar` instead of falling back to English.

## English response

Success is HTTP 200, `Content-Type: application/json`, and `Content-Language: en`. The body has one key, `data`. English is `translationStatus: "approved"` and `direction: "ltr"`.

The mounted catalogue returns all five articles, in the order of `HELP_ARTICLE_IDS`. The example below is the payments entry. The other four use the same fields. Their titles and slugs are in the identity table later in this document. Source sentences live in `articles.js` and are not repeated here in full.

```json
{
  "data": {
    "language": "en",
    "direction": "ltr",
    "translationStatus": "approved",
    "categories": [
      {
        "id": "payments",
        "label": "Payments & escrow",
        "description": "EGP payments, milestones, and simulated Phase 1 flows."
      }
    ],
    "articles": [
      {
        "id": "help_article_egp_payments",
        "slug": "egp-payments-overview",
        "categoryId": "payments",
        "title": "Payments are in EGP only",
        "summary": "All prices and milestones on the platform use Egyptian pounds (EGP).",
        "body": [
          "The platform currency is EGP. Do not expect multi-currency checkout in Phase 1.",
          "Escrow and live payment credentials are out of scope for this frontend demonstration.",
          "Amounts shown on completed jobs are mock figures for UI review."
        ],
        "tags": ["payments", "egp"]
      }
    ]
  }
}
```

The stored record also has `en`, `ar`, and `arStatus` on each sentence. Those source fields are not copied into `data`. Tag display labels are not copied either. `tags` stays `["payments", "egp"]`.

## Arabic response

The same URL with `?lang=ar` is HTTP 200 and `Content-Language: ar`. IDs, slugs, category IDs, and tag tokens match the English list. Direction is `rtl`. `translationStatus` is `draft` for the whole catalogue, including sentences that have Arabic text.

Category descriptions have no Arabic draft. Each public description is `null`. It is not replaced with the English sentence.

```json
{
  "data": {
    "language": "ar",
    "direction": "rtl",
    "translationStatus": "draft",
    "categories": [
      {
        "id": "payments",
        "label": "المدفوعات والضمان",
        "description": null
      }
    ],
    "articles": [
      {
        "id": "help_article_egp_payments",
        "slug": "egp-payments-overview",
        "categoryId": "payments",
        "title": "المدفوعات بالجنيه المصري فقط",
        "summary": "جميع الأسعار والمراحل المالية في المنصة بالجنيه المصري.",
        "body": [
          "عملة المنصة هي الجنيه المصري. الدفع بعملات متعددة غير متاح في المرحلة الأولى.",
          "الضمان الحقيقي وبيانات الدفع الفعلية خارج نطاق عرض الواجهة.",
          "المبالغ المعروضة في الأعمال المكتملة أرقام افتراضية لمراجعة الواجهة."
        ],
        "tags": ["payments", "egp"]
      }
    ]
  }
}
```

The five current articles do have Arabic titles, summaries, and paragraphs.

A missing draft on any of those fields would still be `null` in that position. The article page shows the slug when `title` is `null`, skips a `null` summary, and omits a `null` paragraph without renumbering the rest.

A category chip shows the category id when `label` is `null`.

`arStatus` (`"draft"` or `"missing"`) stays on the source field. Clients see the catalogue-level `translationStatus` and the `null` sentence. The screens do not render the words `approved` or `draft`.

## Successful empty catalogue

An empty article list is HTTP 200. It is not a validation error and it is not a 404. The mounted server does not expose a switch for this. A caller of `createHelpRouter({ articles: [], categories: [] })` produces it. The approved files still contain five articles, and `validateHelpCatalogue()` still passes for that source.

Language still selects the status and direction. An empty Arabic list stays `draft` and `rtl`.

```json
{
  "data": {
    "language": "ar",
    "direction": "rtl",
    "translationStatus": "draft",
    "categories": [],
    "articles": []
  }
}
```

An empty article list may still include categories when those categories were supplied to the router. The client treats `articles: []` as success. The list page then uses the catalogue empty sentence, “No help articles are available.”, and does not offer Clear filters. A typed query does not change that sentence, because there is nothing to search. FAQs can still appear, because they are not part of this response.

## Validation and structured errors

Language failures become `AppError(400, "VALIDATION_ERROR", message, details)`. The shared `errorHandler` writes the envelope. Help does not set `Content-Language` on an error.

`lang=fr`, `lang=EN`, and `lang=` all use the same summary and the same detail:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Help Center articles can be requested in English (en) or Arabic (ar).",
    "details": [
      {
        "field": "lang",
        "message": "Use en or ar."
      }
    ]
  }
}
```

A repeated `lang` keeps that summary and changes the detail:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Help Center articles can be requested in English (en) or Arabic (ar).",
    "details": [
      {
        "field": "lang",
        "message": "Provide one language code."
      }
    ]
  }
}
```

A mapping failure that is a `HelpCatalogueMappingError` is also HTTP 400 and `VALIDATION_ERROR`. Its `details` array is empty, and the message is the mapper’s own sentence. The query parser rejects a bad `lang` before the mapper runs, so a normal request does not see that second sentence. One mapper sentence, used only when the mapper itself rejects the language, is:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Help Center articles can be mapped in English (en) or Arabic (ar) only.",
    "details": []
  }
}
```

Other mapper sentences name the broken record, such as a missing id or a missing English sentence. They use this same envelope.

Anything else thrown from the handler is not an `AppError`. The shared handler responds with HTTP 500, code `INTERNAL_ERROR`, message `Something went wrong.`, and `details: []`. It logs the error name only.

```json
{
  "error": {
    "code": "INTERNAL_ERROR",
    "message": "Something went wrong.",
    "details": []
  }
}
```

Unknown paths use the shared body below. `GET /api/v1/help` and `POST /api/v1/help/articles` both return it.

```json
{
  "error": {
    "code": "NOT_FOUND",
    "message": "Resource not found.",
    "details": []
  }
}
```

The sample error in API Contracts uses a different summary (“Please review the submitted information.”). Help uses the language summary above. That difference is not a second error format. Both use `{ error: { code, message, details } }`.

`readCatalogue` accepts a success only when all of the following hold.

- The body is an object whose `data` is an object.
- `data.language` is `en` or `ar`.
- `data.direction` is `rtl` when the language is `ar`, and `ltr` otherwise.
- `data.translationStatus` is `approved` or `draft`.
- `Content-Language`, when the header is present, matches that language after trim and lower-casing. A missing header is allowed.
- `categories` and `articles` are arrays. Either array may be empty.
- Each category has a non-blank `id`. `label` and `description` are a non-blank string or `null`.
- Each article has a non-blank `id`, `slug`, and `categoryId`, a `body` array, and a `tags` array of non-blank strings.

A blank string is not treated as a missing translation. The original id and slug text is kept, including characters the server stored. Fields outside this list are not returned to the page. A JSON success that fails these checks is `MALFORMED_RESPONSE` with `status` left `null`. A successful body that is not JSON uses the same code and keeps the HTTP status.

The browser client adds codes that never come from this route:

| Client code | When |
| --- | --- |
| `VALIDATION_ERROR` | `language` or `baseUrl` is rejected before `fetch`. Status is set to 400 for a bad language. No request is sent. |
| `NETWORK_ERROR` | `fetch` rejects, or `fetch` itself is missing. Status is `null`. |
| `HTTP_ERROR` | The response is not OK and the body is not a complete `{ error: { code, message, details } }` envelope. The fixed message is “Help Center articles could not be loaded.” The response text is not copied. |
| `MALFORMED_RESPONSE` | HTTP 200 whose body is not the public catalogue, whose direction disagrees with `language`, or whose `Content-Language` disagrees with `data.language`. |
| `AbortError` | The signal was already aborted, or `fetch` was aborted. This is not stored as a visitor-facing error. |

The list page and the article page do not show `error.message`, `error.code`, or the HTTP status. Both show the dictionary sentence for “Help articles could not be loaded.” and a retry control.

Retry calls the hook again for the language already selected. Search text and the selected category are left as they were.

```jsx
{/* The client message stays on the error. Visitors read this dictionary title. */}
<ErrorState
  title={t("Help articles could not be loaded.")}
  description=""
  onRetry={retry}
  retryLabel={t("Try again")}
/>
```

## Stable IDs, slugs, categories, and tag tokens

One article record holds both languages. The id does not change when `lang` changes. Slugs are the `/help/:articleSlug` keys and are not translated. Lookup is exact: a different case, a title, or an id does not select the article. If two supplied articles shared a slug, `findHelpArticleBySlug` would return the first. The source check rejects that duplicate before the mounted catalogue can contain it.

The public mapper copies `id`, `slug`, and `categoryId` unchanged. It requires a non-blank string for each. An injected article may have an empty `body` array. The approved source may not: `validateHelpCatalogue` requires at least one paragraph and at least one tag. The mapper copies tags into a new array, so a caller cannot change `HELP_ARTICLES` by editing the response.

| ID | Slug | Category ID | Tag tokens |
| --- | --- | --- | --- |
| `help_article_create_profile` | `create-your-profile` | `getting-started` | `profile`, `students`, `clients` |
| `help_article_reviews` | `how-reviews-work` | `reviews-profiles` | `reviews`, `ratings` |
| `help_article_egp_payments` | `egp-payments-overview` | `payments` | `payments`, `egp` |
| `help_article_contact_support` | `contacting-support` | `safety` | `support`, `help` |
| `help_article_post_project` | `posting-a-project` | `projects-services` | `projects`, `clients` |

| Category ID | English label | Arabic label |
| --- | --- | --- |
| `getting-started` | Getting started | البدء |
| `projects-services` | Projects & services | المشاريع والخدمات |
| `payments` | Payments & escrow | المدفوعات والضمان |
| `reviews-profiles` | Profiles & reviews | الملفات والتقييمات |
| `safety` | Safety & support | السلامة والدعم |

Arabic category descriptions are `null` for every row. English descriptions are the sentences in `categories.js`. The list screen does not render descriptions. The article screen renders the category label above the title when that label is a non-empty string.

Tag tokens are copied unchanged. The visible label comes from `t(token)` through `helpTagLabel`. The article page keeps the token on `data-tag` and uses it as the React key. A token with no dictionary entry stays visible as the token.

Search compares the query with the title, summary, paragraphs, tokens, and those display labels. Slugs and ids are not part of that comparison. A label is not written back onto `article.tags`.

`HELP_TAG_LABELS` is the source map used by the catalogue check. It is not a response field. Its English value is the token, and its Arabic value is the existing draft. The screen does not read this map. It reads the i18n dictionary.

| Token | Arabic draft stored for the source check |
| --- | --- |
| `profile` | ملف شخصي |
| `students` | طلاب |
| `clients` | عملاء |
| `reviews` | تقييمات |
| `ratings` | التقييمات |
| `payments` | المدفوعات |
| `egp` | جنيه مصري |
| `support` | الدعم |
| `help` | المساعدة |
| `projects` | مشاريع |

Category ids are stable, so a selected chip remains selected after the language changes. The chip label updates when the new catalogue arrives.

## Translation status and missing translations

| Language | `translationStatus` | Direction | Missing sentence |
| --- | --- | --- | --- |
| `en` | `approved` | `ltr` | Rejected. English source text must be a non-empty string. |
| `ar` | `draft` | `rtl` | Public field is `null`. English is not substituted. |

The Arabic wording is the assistant-authored Modern Standard Arabic draft already stored for the Help Center. [Localization](../03-DESIGN/LOCALIZATION.md) says that draft is awaiting team review. `HELP_TRANSLATION_STATUS.ar.description` records the same limit. Publishing `translationStatus: "draft"` does not approve the translation, and OD-12 remains open.

The client rejects a success whose `translationStatus` is neither `approved` nor `draft`, and a success whose `direction` is not `rtl` for Arabic or `ltr` for English. It does not promote a draft to approved.

## Authentication-free and database-free design

The route does not read a session and does not require a cookie or a bearer token. `GET /api/v1/help/articles` with `Authorization: Bearer local-demo-token` still returns HTTP 200 and the same public list. The token is not checked by this module.

The Help module does not import Prisma, `pg`, or a database URL. Articles are the frozen objects in `articles.js`. Restarting the server does not change them, and there is no write route that could. `HELP_CATALOG` is not read. An environment switch for an empty catalogue was left out of this implementation. Empty responses exist only when code passes an empty array into `createHelpRouter`.

Health stays a flat JSON object, `{ "status": "ok", "message": "MIU backend is running" }`. Help does not reuse that shape. Help success is `{ "data": { ... } }`.

## Request cancellation and stale-response protection

`useHelpArticles` keeps three separate guards.

1. The effect sets state to loading and `catalogue: null` before the next request. English text is not left on screen while Arabic is loading. Category chips are rendered only while status is `ready`, so the previous language’s labels are not kept during that wait.
2. Cleanup sets `active` to false and then aborts the `AbortController`. `settleHelpArticles` returns `null` for an inactive result and for an error whose `name` is `AbortError`, so `setState` is not called. The flag is cleared first, so a result that already finished is ignored even when the abort rejection arrives on a later turn.
3. `helpRequestForLanguage` turns the returned state back into loading when `catalogue.language` is not the provider language. That covers the paint that happens after the provider changes and before the effect clears state. An error state has `catalogue: null`, so this guard does not hide it.

```javascript
// Language and retryCount are the only reasons to start a new request.
useEffect(() => {
  const controller = new AbortController();
  let active = true;

  setState(loadingHelpState());

  getHelpArticles({
    language,
    signal: controller.signal,
  })
    .then((catalogue) => {
      const next = settleHelpArticles(active, { catalogue });

      if (next) {
        setState(next);
      }
    })
    .catch((error) => {
      // AbortError and an inactive request both return null.
      const next = settleHelpArticles(active, { error });

      if (next) {
        setState(next);
      }
    });

  return () => {
    // Clear the flag first so a late result cannot paint.
    active = false;
    controller.abort();
  };
}, [language, retryCount]);
```

The effect also sends a rejection through the same `settleHelpArticles` check. A failure that is still current stores status `error` and `catalogue: null`. Fixture articles are not inserted. Retry increments `retryCount`, which reruns the effect, clears the catalogue, and sends a new request. A retry that is still failing cannot leave the previous list visible.

The client itself rethrows `AbortError` from `fetch`. A signal that is already aborted throws `AbortError` before `fetch` is called. Each mounted Help page owns one hook, so the list and the article page do not share a request or a cache. Changing only the article slug does not change `language` or `retryCount`, and that page does not fetch again.

## Search, filtering, and localized labels

Filtering happens after a successful response. The API does not accept a search string or a category id.

`filterHelpArticles` applies the category first. `"all"` keeps every category. A blank query keeps every article in that category. `null`, an empty string, and surrounding spaces are a blank query, not the word “null”. Any other query is a case-insensitive substring of the haystack described above. `null` sentences are skipped, so a missing Arabic paragraph cannot match an English word.

An empty catalogue and a filter are different layers. The HTTP list is unchanged by typing or by choosing a chip.

`helpArticleEmptyKind` looks at `catalogueCount`, which is `catalogue.articles.length`, not the length after filtering. A count of zero is the catalogue sentence even when a query and a category are set.

When the catalogue is non-empty, a non-blank query selects the search sentence even if a category is also selected. A blank query inside one category selects the category sentence.

| What the visitor did | HTTP body | What the list shows |
| --- | --- | --- |
| Opened `/help` for the approved catalogue | Five articles | Those articles, unless a filter hides them |
| Received `articles: []` | Empty article list, HTTP 200 | “No help articles are available.” No Clear filters. FAQs can remain |
| Typed a query that matches nothing, catalogue non-empty | The same full list. No new request | “No articles match “{query}”.” Clear filters resets the query and the category |
| Chose a category and left the query blank, with no article in it | The same full list | “No articles in this category.” Clear filters is offered |
| Chose a category and typed a query, with no match | The same full list | The search sentence. The query wins over the category sentence |
| Opened `/help/missing-article` after the list loaded | The full list for that language | “Article not found”, not the empty-catalogue sentence |

`helpArticleEmptyKind` chooses the sentence when the visible article list is empty:

| Condition | Kind | Sentence key | Clear filters |
| --- | --- | --- | --- |
| `articles.length === 0` on the response, even if a query or category is set | `catalogue` | No help articles are available. | Not offered |
| Catalogue has articles, and the query is not blank | `search` | No articles match “{query}”. | Offered. Clears the query and the category |
| Catalogue has articles, the query is blank, and the category is not `all` | `category` | No articles in this category. | Offered |

The result line counts the articles that passed the filter and the FAQs that passed the same query and category. Counts use `helpCountedLabel` in this feature. English uses one and other. Arabic uses `Intl.PluralRules("ar-EG")` and Eastern Arabic digits. Those phrases are inserted into one dictionary sentence. They are a draft, like the rest of the Help Center chrome.

The article list uses `dir={catalogue.direction}` once the catalogue is ready. That attribute follows the response. It is not inferred by inspecting the characters.

## Shared routing and error-handler integration

`backend/src/app.js` mounts `routes` at `/api/v1`, then `notFoundHandler`, then `errorHandler`. The Help router is registered in `routes.js` before those handlers. A mount after `notFoundHandler` would never run, because every path would already be a 404.

Help does not install its own not-found or error middleware.

```javascript
// No router options. This process serves the approved five-article catalogue.
// The public path is GET /api/v1/help/articles.
router.use(
  "/help",
  require("./modules/help/help.routes").createHelpRouter(),
);
```

Help calls `next(error)` for a rejected language and for a mapping failure. It does not send its own 404 or 500 body. Unknown routes and unexpected exceptions therefore keep the shared JSON envelope, including `details: []` when the handler has no field messages.

`express.json()` is applied to the whole application. Help’s public method is GET, so a JSON body is not part of the contract. A failed JSON parse on some other request is the shared `INVALID_JSON` response and is not produced by this module.

Frontend routes `/help`, `/help/:articleSlug`, and `/support/contact` are public in `routeConfig.js`. The first two render Member 4’s pages. The contact route still renders the existing support page.

## Outstanding shared contract confirmation

The following points are still open. This document records the behavior that is implemented. It does not record another member’s approval.

- [API Contracts](API_CONTRACTS.md) does not list `GET /api/v1/help/articles`, and its status is still “draft-not-implemented”. Phase 2 says another core member reviews each shared contract, and that Member 3 reviews Member 4’s endpoint. That review is not recorded here.
- The suggested error summary in API Contracts is not the summary this route returns for `lang`. The envelope shape matches. Help’s field detail is `{ "field": "lang", "message": "..." }`. The message text should be confirmed if a single validation summary is adopted later.
- Pagination is still an open decision in API Contracts. `page` is ignored, and every approved article is returned. There is no cursor, limit, or page object.
- The Help route does not appear in the proposed Support and Quality paths. Those paths are ticket and dispute operations and remain Member 3’s.
- API Contracts also leaves authentication, rate limiting, and the error catalogue open. This route is intentionally public and has no rate limit of its own.
- Arabic article text and Help Center chrome remain an unapproved draft. OD-12 remains open. The API reports `draft` and does not display that status in the page.
- Category descriptions are part of the response and are not shown on the list or article screens.
- FAQs and the support form stay on their existing fixture and Member 3 paths. Submitting a ticket is outside M4-01.
- The empty catalogue is a router option for tests and callers. It is not a public query flag and not an environment variable.
- The Vite `/api` proxy applies to the dev server only. A deployed frontend needs its own way to reach the backend.
- The two Help screens each fetch the list. A language change therefore issues one request per mounted screen, and there is no shared cache to reconcile them.
