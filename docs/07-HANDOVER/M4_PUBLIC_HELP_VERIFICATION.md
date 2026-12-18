# Member 4 — M4-01 public Help Center verification

**Branch:** `m4/public-help`  
**Recorded commit:** `bf4ba7f` (`test(help): add bilingual frontend integration coverage`)  
**Date:** 18 December 2026  
**Scope:** Stage 4 verification of the public Help Center. This note does not change the SRS, mark OD-12 closed, or approve the Arabic draft.

The implementation was already on this commit. Stage 4 Part 1 reviewed the Help Center source and regression tests and did not change them. Stage 4 Part 2 records the checks. No implementation file was edited for this report.

Two kinds of evidence are kept apart below.

Browser interactions were performed at `http://localhost:5173` with the development server and, unless a scenario says otherwise, the real API on port 3099. Clicks, typing, and language changes in those scenarios ran in the browser.

Simulated rendering tests call `renderToStaticMarkup` or the HTTP client. They do not click, run effects, or measure layout. Their results are in “Automated tests” and “Test coverage”. A passing rendering test is not a browser interaction.

## Acceptance criteria

Member 4’s Phase 2 assignment is in `docs/05-DEVELOPMENT/PHASE2_WORK_DISTRIBUTION.md`.

| Criterion | Evidence | Result |
| --- | --- | --- |
| Serve the existing Help Center entries with `GET /api/v1/help/articles` | Passing backend tests assert HTTP 200. The browser rendered the list from that route through the Vite proxy. | Met |
| A small static list in the supported languages | Five titles were visible in each language. Tests lock one shared ID list. No database table. | Met |
| Connect the existing list and handle an empty response | The browser showed the empty sentence after a controlled HTTP 200 with `articles: []`. | Met |
| A visitor can read the list without signing in | `/help` did not redirect to login. Recorded requests had no `Authorization` header. | Met |
| Populated and empty lists are both tested | Browser for both. Backend and frontend tests also cover both. | Met |
| No editing tools | The screens search, filter, and read. They do not edit articles. | Met |
| Ticket submission and staff tools stay with Member 3 | The support form was opened and not submitted. | Met for this scope |

FR-V01 is the visitor rule this list follows: public information is readable without an account, and private account, proposal, order, case, identity, and payment records are not part of the response. FR-V05 is the language rule. English is the approved source. Arabic is available as a draft, and the screen follows `ltr` or `rtl` with the selected language. OD-12 remains open.

The definition of done for M4 and M5 also asks for the endpoint, an example response, focused tests, and a screen check in English and Arabic. Those are recorded below. This document does not mark the requirement complete in the SRS.

## Preconditions

These held for every browser scenario:

- The working tree was `m4/public-help` at `bf4ba7f`.
- No account was signed in.
- The backend was started with `node src/server.js` and listened on `http://localhost:3099`.
- The frontend was started with `npm run dev` and served `http://localhost:5173`.
- Vite forwarded `/api` to `http://localhost:3099` for that dev server only. `vite build` and `vite preview` do not use the proxy.
- The browser opened `/help` with Arabic already stored in `miu.language`. This session did not set that value.

Both processes were stopped after the browser checks. Their exit code was the result of stopping the process, not a failed request.

The language control used in the browser was the header disclosure labeled “اللغة AR” or “Language EN”. Choosing English or العربية in that menu changed the language. Opening Appearance settings showed the theme control and was not the control used for these switches.

## Browser scenarios

### Signed-out public list

**Preconditions.** The common preconditions above. Language stored as Arabic.

**Steps.**

1. Open `http://localhost:5173/help`.
2. Read the first paint before the article request settles.
3. Read the list after the articles are visible.

**Expected.** A visitor reaches the Help Center without signing in. The first paint is loading, not a fixture article. The settled list is the Arabic catalogue, right to left, with the FAQ still present.

**Observed.** The first paint included the status “جارٍ تحميل مقالات المساعدة…” and the expanded FAQ “من يمكنه استخدام منصة MIU للعمل الحر؟”. The URL stayed `/help`. The page did not redirect to login and did not show the access-denied sentence.

After the response, `document.documentElement` and the article list were both `dir="rtl"`. The five visible titles were:

- أنشئ ملفك الشخصي وأكمله
- كيف تعمل التقييمات
- المدفوعات بالجنيه المصري فقط
- تواصل مع دعم المجتمع الجامعي
- نشر مشروع (نظرة عامة)

The category chip المدفوعات والضمان was present. The browser did not record the HTTP status of this first response. The passing backend test “GET /api/v1/help/articles on the application returns approved English” asserts HTTP 200, `Content-Language: en`, and this envelope for the default request:

```json
{
  "data": {
    "language": "en",
    "direction": "ltr",
    "translationStatus": "approved"
  }
}
```

The same test asserts that the article IDs equal `HELP_ARTICLE_IDS` and that `ticketId` is absent. That assertion is test evidence, not a response body copied from the browser.

### Article navigation and a stable slug

**Preconditions.** The Arabic list from the previous scenario was visible.

**Steps.**

1. Activate the article whose title is “المدفوعات بالجنيه المصري فقط”.
2. Read the URL, heading, direction, and tag elements.
3. Activate “العودة إلى مركز المساعدة →”.

**Expected.** The public slug for that article is `egp-payments-overview` in Arabic. The tag token stays the API token. Back returns to the list.

**Observed.** The URL became `/help/egp-payments-overview`. The heading was “المدفوعات بالجنيه المصري فقط”. The article element was `dir="rtl"`. The body included “عملة المنصة هي الجنيه المصري.” The tag elements were:

```json
[
  { "token": "payments", "label": "المدفوعات" },
  { "token": "egp", "label": "جنيه مصري" }
]
```

Back returned to `/help`. The article id was not read from the DOM. ID equality is covered by the backend tests in “Identity consistency”.

### Language switch on the same slug

**Preconditions.** The Arabic payments article was open at `/help/egp-payments-overview`.

**Steps.**

1. Open the language disclosure.
2. Choose English.
3. Read the first paint, then the settled article.
4. Return to `/help` and read the English titles.

**Expected.** The slug does not change. English chrome appears immediately. The Arabic article does not remain while English is loading. The settled article is left to right and uses the English title. Tag tokens stay `payments` and `egp`.

**Observed.** The first paint used English chrome and the status “Loading help articles…”. The Arabic title was not on the page. The URL stayed `/help/egp-payments-overview`.

The settled article was `dir="ltr"` on both the document and the article. The heading was “Payments are in EGP only”. The tags were `payments` / `payments` and `egp` / `egp`. The Arabic title was absent.

The English list then showed these five titles:

- Create and complete your profile
- How reviews and ratings work
- Payments are in EGP only
- Contact campus support
- Posting a project (overview)

### Search, category, and Clear filters

**Preconditions.** The English list at `/help` showed five articles. The search box was empty.

**Steps.**

1. Enter `payments` in “Search help articles”.
2. Choose Getting started while that query remains.
3. Choose Clear filters.
4. Choose Payments & escrow with the search box empty.

**Expected.** The query keeps the payments article and names the query in the count. Combining it with another category is a search miss and offers Clear filters. Clear filters restores the full list and the six FAQs. A category with an empty query keeps that category’s article and FAQ.

**Observed.** After step 1, one article remained: “Payments are in EGP only”. The count was “Showing 1 article and 0 FAQs for “payments”.” The FAQ section said that no FAQ matched.

After step 2, the heading was “No articles match “payments”.” The count was “Showing 0 articles and 0 FAQs for “payments”.” Clear filters was present.

After step 3, the search box was empty. Five articles were back. The first FAQ was expanded again. The count was “Showing 5 articles and 6 FAQs.”

After step 4, the visible article was “Payments are in EGP only” and the visible FAQ was “Which currency does the platform use?” The count was “Showing 1 article and 1 FAQ.”

### Language switch keeps the selected category

**Preconditions.** Payments & escrow was still selected on the English list. The page `fetch` still called the real API.

**Steps.**

1. Open the language disclosure and choose العربية.
2. Read the loading paint and the request recorded by the temporary fetch wrapper.
3. Read the settled Arabic list.

**Expected.** Loading does not keep the English title. The request asks for `lang=ar` without an `Authorization` header. The payments category still applies, so one Arabic article and its FAQ remain.

**Observed.** The loading status was “جارٍ تحميل مقالات المساعدة…”. The English title was gone, and the previous language’s category chips were not shown during loading.

The recorded call was:

```json
{
  "url": "/api/v1/help/articles?lang=ar",
  "headers": {
    "Accept": "application/json"
  }
}
```

No `Authorization` header was present. The same header shape was recorded for the later `lang=en` call and for the retry.

The settled screen showed “المدفوعات بالجنيه المصري فقط” and “ما العملة المستخدمة في المنصة؟”. The count was “مقال واحد وسؤال شائع واحد.”

### Controlled empty response

**Preconditions.** The payments category was still selected. The approved catalogue file was not edited. No empty-catalogue switch was added to the server.

**Steps.**

1. Replace `window.fetch` in that page so the next Help Center URL returns HTTP 200 and the JSON below.
2. Open the language disclosure and choose English.
3. Read the loading paint and the settled main text.
4. Leave the stand-in in place for the following error check.

The stand-in chose `language` from the request URL. For this English switch the body was:

```json
{
  "data": {
    "language": "en",
    "direction": "ltr",
    "translationStatus": "approved",
    "categories": [],
    "articles": []
  }
}
```

The stand-in response used `content-type: application/json` and `content-language: en`. This body was not returned by the backend.

**Expected.** Loading appears, then the empty-catalogue sentence. Clear filters is absent because the list itself is empty, even though a category is still selected. Fixture article titles are absent. The already selected FAQ can remain.

**Observed.** The loading status was “Loading help articles…”. The settled main text included “No help articles are available.” and “Showing 0 articles and 1 FAQ.” The currency FAQ remained. Clear filters was not in the page. “Payments are in EGP only” and “Create and complete your profile” were absent.

The sentence was not “No articles in this category.”

### Controlled HTTP failure and retry

**Preconditions.** The empty stand-in was still installed. The payments category was still selected. The page was in English and showed the empty catalogue.

**Steps.**

1. Change the stand-in so the next Help Center URL returns HTTP 502 with the plain body `secret-ops` and `content-type: text/plain`.
2. Choose العربية.
3. Read the error screen and confirm the response body is not shown.
4. Remove the stand-in so `fetch` is the original function.
5. Activate “إعادة المحاولة”.
6. Read the request and the restored title.

**Expected.** The failure uses the dictionary sentence and a retry control. `secret-ops` is not shown. After the stand-in is removed, retry loads the real Arabic article for the category that is still selected.

**Observed.** The loading status was “جارٍ تحميل مقالات المساعدة…”. The settled screen showed “تعذّر تحميل مقالات المساعدة.” and the button “إعادة المحاولة”. The currency FAQ was still present. `secret-ops` was not in the document.

Four Help Center calls were recorded in this session, in order:

```json
[
  { "url": "/api/v1/help/articles?lang=ar" },
  { "url": "/api/v1/help/articles?lang=en" },
  { "url": "/api/v1/help/articles?lang=ar" },
  { "url": "/api/v1/help/articles?lang=ar" }
]
```

Each recorded header set was only `Accept: application/json`. The second call was the empty stand-in. The third was the 502 stand-in. The fourth was the retry, after the original `fetch` had been restored.

The error sentence was then gone. The visible title was “المدفوعات بالجنيه المصري فقط”. The payments category was still selected, so retry restored that article rather than all five.

The browser did not display an error code. The client test “an HTTP failure without an error envelope hides the response text” covers a non-JSON error body separately. A browser network disconnect was not produced.

### Support form and an unknown slug

**Preconditions.** The Arabic list was visible after retry, with the payments category still selected. `fetch` was the original function.

**Steps.**

1. Activate “التواصل مع الدعم”.
2. Read the URL, heading, and form labels. Do not submit.
3. Open `http://localhost:5173/help/missing-article`.

**Expected.** Contact support opens the existing form for a signed-out visitor. An unknown slug shows the not-found sentence and does not reuse the payments article.

**Observed.** The URL was `/support/contact`. The heading was “التواصل مع الدعم”. The form included الاسم الكامل, البريد الإلكتروني, الموضوع, and the button إرسال الطلب. It was not submitted.

`/help/missing-article` showed the heading “المقال غير موجود”, the sentence “لا يوجد مقال مساعدة يطابق missing-article.”, and “العودة إلى مركز المساعدة →”. The payments title was not used as a fallback. The browser snapshot for this navigation was taken after the page had settled, so it did not record a separate loading paint.

## Identity consistency

The browser compared the payments article across languages by slug, title, direction, and tag token. It did not read article ids from the page.

| Check | Arabic, observed | English, observed |
| --- | --- | --- |
| URL slug | `egp-payments-overview` | `egp-payments-overview` |
| Title | المدفوعات بالجنيه المصري فقط | Payments are in EGP only |
| Direction | `rtl` | `ltr` |
| Tag tokens | `payments`, `egp` | `payments`, `egp` |
| Visible tag labels | المدفوعات, جنيه مصري | `payments`, `egp` |

The five list titles in each language are listed in the scenarios above. They are the same five entries in the same catalogue order. The browser did not open the other four articles, so their slugs were not checked one by one in the browser.

The passing backend test “the mounted Arabic list keeps stable IDs and right-to-left draft text” compares the two real responses. Both are HTTP 200. English uses `translationStatus: "approved"`, `direction: "ltr"`, and `Content-Language: en`. Arabic uses `translationStatus: "draft"`, `direction: "rtl"`, and `Content-Language: ar`. The article id arrays are equal, and the first slug is equal. The id list locked by that test is:

```json
[
  "help_article_create_profile",
  "help_article_reviews",
  "help_article_egp_payments",
  "help_article_contact_support",
  "help_article_post_project"
]
```

That id comparison is test evidence. It was not copied from a browser network panel.

## HTTP results

Browser network status codes for the real populated responses were not recorded. The status codes below are the ones asserted by tests that passed in the Stage 4 backend run, plus the two stand-in responses the browser actually received.

| Request | Status | Where it was established |
| --- | --- | --- |
| `GET /api/v1/help/articles` | 200 | Backend application test. `Content-Language: en`. Body has only `data`. |
| `GET /api/v1/help/articles?lang=ar` | 200 | Backend application test. `Content-Language: ar`. Draft status and the same ids. |
| `GET /api/v1/help/articles` with an injected empty list | 200 | Backend route test. `articles` is `[]`. The approved source still has 5 articles. |
| `GET /api/v1/help/articles?lang=fr` | 400 | Backend application test. `VALIDATION_ERROR`. Detail message “Use en or ar.” |
| `GET /api/v1/help/articles?lang=en&lang=ar` | 400 | Same test. Detail message “Provide one language code.” |
| `GET /api/v1/help` | 404 | Backend application test. |
| `POST /api/v1/help/articles` | 404 | Backend application test. The list is not served for a write. |
| Browser stand-in, empty English list | 200 | Page-local `fetch` only. JSON shown in the empty scenario. |
| Browser stand-in, Arabic failure | 502 | Page-local `fetch` only. Plain body `secret-ops`. |

The 400 body asserted by the mounted-application test has this shape. The summary string is “Help Center articles can be requested in English (en) or Arabic (ar).”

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

The 404 body asserted for `GET /api/v1/help` and for `POST /api/v1/help/articles` is:

```json
{
  "error": {
    "code": "NOT_FOUND",
    "message": "Resource not found.",
    "details": []
  }
}
```

A bearer token on the public GET still returns HTTP 200 in “the mounted Help Center list stays public with a bearer token”. That test was not repeated as a browser login.

## Automated tests

These commands were run on 18 December 2026 against the Help Center work present at `bf4ba7f`. They are not the browser session above.

Help Center frontend tests, from `frontend`:

```text
node --test --test-concurrency=1 src/features/help/__tests__/*.test.js
```

PowerShell does not expand that glob for Node, so the run passed the test file paths explicitly. Result: 44 tests passed, 0 failed, in 33.1 seconds (`duration_ms` 33148.6529). The count includes the article client, catalogue view, copy, pages, integration file, and the existing support-label and support-form tests that live in the same folder.

Backend suite, from `backend`:

```text
npm test
```

That script is `node --test --test-concurrency=1 tests/*.test.js`. Result: 62 tests passed, 0 failed, in 18.1 seconds (`duration_ms` 18139.9449). The 62 include the Help Center catalogue, mapper, route, and mounted-application tests, and also the existing health, taxonomy, and seed tests. `tests/integration/` is outside this script.

The complete frontend suite was last run during Stage 3 Part 4, before the final comment-only formatting of `helpIntegration.test.js`. That run was 432 tests: 431 passed and 1 failed, in 458 seconds. The failure is the footer test in the next section. The four Help Center integration tests passed inside that run. Stage 4 did not repeat the 432-test suite. The later Help Center run, 44 passed, includes the formatted integration file.

## Production build

The last recorded production build was during Stage 3 Part 4, from `frontend`:

```text
npm run build
```

Vite 8.3.2 reported 2308 transformed modules and finished in 2.90 seconds with exit code 0. The main script chunk was `dist/assets/index-DjCKQMIK.js` at 1,026.00 kB (gzip 280.60 kB). The CSS chunk was 387.21 kB (gzip 66.68 kB). Vite warned that a chunk is larger than 500 kB after minification and printed its existing code-splitting suggestion. That warning was not introduced by the Help Center route.

Stage 4 did not run the build again. No implementation file changed after that build. Later edits were comments and line breaks in the integration test, and test files are not part of the production bundle.

## Footer test on the main baseline

This check did not check out `main` and did not edit the footer. The failure was already recorded by the Stage 3 Part 4 frontend suite. The baseline comparison was `git diff` and `git grep` against `origin/main`.

The failing test is `footer copy is from the approved frame and unknown policy destinations are not invented` in `frontend/src/components/navigation/publicShell.test.js`. It renders `PublicFooter` and expects this fragment:

```text
<span>Community Guidelines</span>
```

The assertion is the regular expression `<span[^>]*>Community Guidelines</span>` at line 202. The same test also expects a Safety & Trust span, Privacy, and Terms, and it rejects links whose path is `/safety`, `/community`, or `/guidelines`.

The Stage 3 suite failure gave this actual footer markup. It has Safety & Trust, Help Center, and Contact Us. It has no Community Guidelines span:

```text
<nav aria-label="Support">
  <h2>Support</h2>
  <ul>
    <li><span class="miu-public-link">Safety &amp; Trust</span></li>
    <li><a class="miu-public-link" href="/help">Help Center</a></li>
    <li><a class="miu-public-link" href="/support/contact">Contact Us</a></li>
  </ul>
</nav>
```

`origin/main` at this comparison was `76bf3b1` (`fix(dashboards): update More navigation and unify dashboard theme`). `git diff --stat origin/main` was empty for:

- `frontend/src/components/navigation/publicShell.test.js`
- `frontend/src/components/navigation/publicShellContent.js`
- `frontend/src/components/navigation/PublicFooter.jsx`

`git grep` found `Community Guidelines` only in `publicShell.test.js`, on both `HEAD` and `origin/main`. On `origin/main`, `publicShellContent.js` contains `{ key: "safety", label: "Safety & Trust" }` and does not contain Community Guidelines. The current `FOOTER_GROUPS` Support entries are Safety & Trust, Help Center, and Contact Us.

During the browser session the English footer showed Safety & Trust, Help Center, and Contact Us. The Arabic footer showed السلامة والثقة, مركز المساعدة, and تواصل معنا. Neither showed Community Guidelines.

The failure is on the main baseline. The test was not run a second time on a checked-out `main`. The file identity is the evidence that the same assertion and the same footer source are on `origin/main`. The files were not modified.

## Test coverage

The mapping below uses tests that passed in the Stage 4 runs, or, for the full frontend suite, the Stage 3 Part 4 run. Rendering tests are not browser clicks.

| M4-01 criterion | Tests that lock it | What they do not do |
| --- | --- | --- |
| Public `GET /api/v1/help/articles` | `help-articles.app.test.js`, `help-articles.route.test.js` | They do not open a browser. |
| English and Arabic, same ids and slugs | `help-articles.app.test.js`, `help-articles.catalog.test.js`, `help-articles.map.test.js`, `getHelpArticles.test.js` | The browser checked the payments slug and the five titles, not every slug. |
| Empty list is success | Backend route test with an injected `[]`. `getHelpArticles.test.js`. `helpCopy.test.js` treats catalogue count 0 as the catalogue sentence even with a query and a category. | The browser empty body was a page-local stand-in, not this injected router. |
| Signed-out read | App test for an anonymous GET and a bearer token that still receives 200. `helpIntegration.test.js` renders `/help` with an anonymous session. | The integration render does not perform the fetch. The browser recorded the headers. |
| Loading, error, retry, not-found | `helpPages.test.js` and `helpIntegration.test.js` render those screens from a supplied state or a parsed client result. | They do not click Try again or Clear filters. The browser did. |
| Search, category, tag label | `helpCatalogueView.test.js`, `helpCopy.test.js`, `helpPages.test.js` | They do not type into the search box. The browser did. |
| No database and no empty demo switch | `help-articles.catalog.test.js` | It does not prove the browser stand-in was absent from the server. The stand-in was installed only in that page. |
| FAQ and support form remain | `helpPages.test.js` and `helpIntegration.test.js` assert the FAQ question and the support form fields. | The support form was not submitted in the browser. |

`helpIntegration.test.js` states in its header that `renderToStaticMarkup` does not run effects or clicks, and that a settled screen is a parsed catalogue passed through `requestState`.

## English and Arabic

English copy on the settled screens matched the approved catalogue titles and the dictionary chrome, including “Help Center”, “Loading help articles…”, “Try again”, and “Showing 5 articles and 6 FAQs.”

Arabic copy matched the catalogue and the draft dictionary, including “مركز المساعدة”, “جارٍ تحميل مقالات المساعدة…”, “لا توجد مقالات مساعدة متاحة.”, and “تعذّر تحميل مقالات المساعدة.” Direction followed the language: `rtl` for Arabic pages and the Arabic article, `ltr` after the switch to English.

## Translation approval

English catalogue text is the approved source. The passing mounted-application test asserts `translationStatus: "approved"` for English and `translationStatus: "draft"` for Arabic. The browser did not display those status strings.

Arabic article text and the Help Center chrome in `frontend/src/i18n/helpMessages.js` are the same unapproved assistant-authored draft described in `docs/03-DESIGN/LOCALIZATION.md`. A missing Arabic field stays null and is not replaced with English. That null rule is locked by the mapper tests. The screen does not show an “approved translation” claim.

Remaining approval requirements:

- OD-12 is open. Supported languages, approved translations, and right-to-left interaction details are not closed by this note.
- `docs/03-DESIGN/LOCALIZATION.md` still classifies the Arabic wording as an assistant-authored draft awaiting team review. It is not a university translation.
- FR-V05 allows a language choice when an approved translation exists. This Help Center exposes Arabic as a draft. The verification does not change that status.
- This document does not mark FR-V01 or FR-V05 complete in the SRS.

## Remaining limitations

- The integration and page tests do not click Try again, Clear filters, Read article, or the language control. Those clicks were done in the browser and are not reproduced by `renderToStaticMarkup`.
- A browser network disconnect was not produced. The browser failure was the controlled HTTP 502. The client test covers a thrown network error separately.
- The empty and 502 bodies existed only in that page’s `fetch` stand-in. They were not a backend flag, and the approved catalogue was not changed.
- The payments category remained selected through the empty response, the error, and the retry. Recovery therefore showed the payments article, not the full list, until a later visit with All selected.
- The support form was opened and not submitted.
- The unknown-slug navigation was read after it settled, so that visit did not record a loading status.
- Real populated responses were not saved from the browser network panel. Their HTTP 200 status and `Content-Language` values come from the passing backend tests.
- The `/api` proxy is a development-server setting. A production host still needs its own way to reach the API.
- The production bundle still has the existing chunk-size warning. Stage 4 did not repeat `npm run build`.
- The footer test failure remains on `origin/main` and was left unchanged. The test was not re-run on a checked-out `main`.
- Arabic wording is still a draft, and OD-12 is still open.
