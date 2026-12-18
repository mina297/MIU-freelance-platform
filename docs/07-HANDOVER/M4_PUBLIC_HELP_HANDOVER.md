# Member 4 — M4-01 handover and demo instructions

**Branch:** `m4/public-help`  
**Commit named for this handover:** `a8b1613`  
**Date:** 18 December 2026

This note is the demo script for the public Help Center. Behavior and response shapes are specified in [M4 public help architecture](../04-ARCHITECTURE/M4_PUBLIC_HELP.md). Browser observations, HTTP examples, and recorded test numbers are in [M4 public help verification](M4_PUBLIC_HELP_VERIFICATION.md). Those two documents stay the detailed record. This file does not repeat them and does not close the SRS, OD-12, or the Arabic draft.

The verification note was written against `bf4ba7f`. Stages 1 through 4 and the architecture document were then committed. The numbers below are the runs recorded in that verification note. This handover does not add a new test run.

The older [Member 4 UI handover](MEMBER4_UI_HANDOVER.md) describes the Phase 1 public pages. It is not this API assignment.

Follow the browser sections in order. Search and category checks use the real catalogue. The empty and error stand-ins come after that. Restoring `window.fetch` comes before the support form and the unknown slug.

## Scope and completed deliverables

Member 4’s assignment is in [Phase 2 work distribution](../05-DEVELOPMENT/PHASE2_WORK_DISTRIBUTION.md): serve the existing Help Center through `GET /api/v1/help/articles`, connect the existing list, and handle an empty response. A visitor can read the list without an account. No database table and no editing tool are required. Member 3 still owns ticket submission and staff tools.

| Deliverable | Where it lives |
| --- | --- |
| Static bilingual catalogue, stable IDs, draft Arabic status | `backend/src/modules/help/` |
| Public GET route on the shared Express application | `backend/src/routes.js` mounts `/help` |
| Anonymous client, cancellation, and the existing screens | `frontend/src/features/help/` |
| Dev-server proxy from `/api` to port 3099 | `frontend/vite.config.js` `server.proxy` |
| Focused backend and frontend tests | `backend/tests/help-articles.*.test.js` and `frontend/src/features/help/__tests__/` |
| Verification record and architecture note | The two documents linked above |

FR-V01 is the visitor rule for this list. FR-V05 is the language and direction rule. English is the approved source. Arabic is served as a draft.

## Prerequisites

Use two PowerShell windows. Start each one in the repository root, the folder that contains `backend` and `frontend`. Quote the path. This clone’s root contains spaces.

- Node.js is installed, and `npm install` has already been run in `backend` and `frontend`. The recorded demo did not reinstall dependencies.
- The Help list does not read PostgreSQL. Starting the server for this demo does not require a Help-specific migration or seed.
- No account is required. Stay signed out. Do not open a dashboard session in the demo browser.
- The language control is the header disclosure labeled “Language EN” or “اللغة AR”. Appearance settings changes the theme and was not the control used in the recorded demo.
- A first visit uses English unless `miu.language` is already `ar`. The recorded browser session already had Arabic stored. The steps below set the language from the disclosure so a fresh session can follow them.
- If Vite prints a port other than 5173, use that port in the browser URLs below. The recorded demo used `http://localhost:5173`.

## Local setup

The first window starts the API and is left running. The recorded verification started this same server with `node src/server.js`. `npm start` runs that file. Port 3099 is used when `PORT` is not set.

```powershell
# First window. Quote the path because it contains spaces.
Set-Location "C:\Users\samag\Desktop\Freelancing program\MIU-freelance-platform\backend"
npm start
```

Wait until the process prints `MIU backend running on http://localhost:3099` and the health URL. Leave this window open.

The second window starts the React dev server. Its proxy forwards `/api` to port 3099. `npm run build` and `npm run preview` do not use that proxy.

```powershell
# Second window. Start from the frontend directory, not from backend.
Set-Location "C:\Users\samag\Desktop\Freelancing program\MIU-freelance-platform\frontend"
npm run dev
```

Leave both processes running until the cleanup section.

## Public API checks

Run these from either PowerShell window after the backend is listening. They call port 3099 directly, so the Vite proxy is not involved. They are demo commands, not a second recorded test run. Status codes and envelopes asserted by the passing tests are in the verification note.

Confirm the process before calling Help. Health is a flat object. The architecture note has its shape. Help success is `{ data }` instead.

```powershell
# Setup check only. This is not the Help catalogue.
Invoke-RestMethod -Uri http://localhost:3099/api/v1/health
```

Read the English catalogue, then the Arabic catalogue. Compare `language`, `direction`, `translationStatus`, and the article `id` and `slug` lists. English is `approved` and `ltr`. Arabic is `draft` and `rtl`. The ids and slugs match. Tag values stay tokens such as `payments` and `egp`. The id list locked by the tests is in the verification note.

```powershell
# Omitted lang is English. Arabic is an explicit query.
$english = Invoke-RestMethod `
  -Uri http://localhost:3099/api/v1/help/articles
$arabic = Invoke-RestMethod `
  -Uri "http://localhost:3099/api/v1/help/articles?lang=ar"

$english.data.language
$english.data.direction
$english.data.translationStatus
$arabic.data.language
$arabic.data.direction
$arabic.data.translationStatus
$english.data.articles.id
$arabic.data.articles.id
```

`Invoke-RestMethod` does not print headers. `Content-Language` on the success responses is asserted by the backend tests cited in the verification note: `en` for the default list and `ar` for `lang=ar`.

`lang=fr` and a repeated `lang` are HTTP 400. `GET /api/v1/help` and `POST /api/v1/help/articles` are HTTP 404. Windows PowerShell’s `Invoke-WebRequest` raises on those non-success statuses, so use the recorded envelopes in the verification note rather than treating the PowerShell error as a different API result.

A bearer token does not change the public GET. That was asserted by a backend test, not by signing in through the browser.

## Populated English and Arabic demo

Open `http://localhost:5173/help` while signed out. The address must stay `/help`.

1. If the page is not already English, choose English in the header language disclosure.
2. The first paint is the loading sentence, not a fixture article title. Category chips appear after the list settles.
3. Read the five English titles. They are the catalogue order in the verification note, beginning with “Create and complete your profile” and including “Payments are in EGP only”.
4. Open “Payments are in EGP only”. The URL becomes `/help/egp-payments-overview`. The article is `dir="ltr"`. The visible tags are `payments` and `egp`, and those same tokens are the underlying tag values.
5. Choose العربية in the header disclosure. The slug stays `egp-payments-overview`. Loading replaces the English title. The settled heading is “المدفوعات بالجنيه المصري فقط”, and the article is `dir="rtl"`.
6. Use the back control to return to `/help`. The Arabic list shows the five titles recorded in the verification note. The document direction is `rtl`.

Returning to the list mounts the page again. A category chosen before opening the article is not still selected. The filter steps below start from that full list.

The browser did not display article IDs. ID equality is a backend test result, cited in the verification note.

## Search, category, and Clear filters

Do this on the real catalogue, before any `window.fetch` stand-in. Switch the list to English first. The search box label is “Search help articles”.

The API is not called again for the search or the chip. Clearing filters resets both the query and the category.

1. Search for `payments`. One article remained, “Payments are in EGP only”. The count named the query. No FAQ matched.
2. Choose Getting started while `payments` is still in the box. The recorded heading was “No articles match “payments”.” Clear filters was present.
3. Clear filters. Five articles and six FAQs returned. The count was “Showing 5 articles and 6 FAQs.”
4. Choose Payments & escrow with an empty search. One article and one FAQ remained. The count was “Showing 1 article and 1 FAQ.”

Leave Payments & escrow selected. The next language change and the stand-ins depend on that chip.

## Language change on the real list

With Payments & escrow still selected, choose العربية. Stay on `/help`. Do not install a fetch stand-in yet.

Loading uses “جارٍ تحميل مقالات المساعدة…”. The English title and the previous chips are not kept on that paint. The settled list is one Arabic article, “المدفوعات بالجنيه المصري فقط”, and one FAQ. The recorded count was “مقال واحد وسؤال شائع واحد.” The verification note has the recorded request: `lang=ar` and `Accept: application/json`, with no `Authorization` header.

## Empty catalogue demo

Do not edit `articles.js`, `categories.js`, or the mounted router. The running server keeps serving the five approved articles. `HELP_CATALOG` is not a switch.

The recorded empty screen was a page-local stand-in. It answered only the Help Center URL with HTTP 200, `content-type: application/json`, and `content-language: en`. The backend did not return that body.

Open the browser tools on the `localhost:5173` tab and use that page’s console. Do not paste these scripts into PowerShell. `const` in one console paste is not visible to the next paste, so the original fetch is stored on `window`.

The payments chip should still be selected from the previous section. Paste the stand-in, then choose English. Choosing the language is what sends the request. The stand-in body is English, so use it only for that English switch. A success whose `language` does not match the request is rejected by the client.

```javascript
// Page-local empty list. The approved catalogue files are not edited.
// Later snippets restore window.__helpOriginalFetch.
window.__helpOriginalFetch = window.fetch;

window.fetch = async (input, init) => {
  const url = String(input);

  if (!url.includes("/api/v1/help/articles")) {
    return window.__helpOriginalFetch(input, init);
  }

  return new Response(
    JSON.stringify({
      data: {
        language: "en",
        direction: "ltr",
        translationStatus: "approved",
        categories: [],
        articles: [],
      },
    }),
    {
      status: 200,
      headers: {
        "content-type": "application/json",
        "content-language": "en",
      },
    },
  );
};
```

The recorded English result was “Loading help articles…”, then “No help articles are available.” and “Showing 0 articles and 1 FAQ.” Clear filters was absent. The currency FAQ remained. “Payments are in EGP only” was absent. The sentence was not “No articles in this category.” The payments chip can still be selected. An empty article list uses the catalogue sentence even when a category is selected.

An injected empty list is also covered by the backend route test named in the verification note. That test does not change the approved source.

## Error and retry

Keep the same console session and the same selected category. Replace the empty stand-in with a failed response, then choose العربية so the page requests articles again.

The button on this Arabic screen is “إعادة المحاولة”, not the English “Try again”.

```javascript
// Non-JSON failure for the next Help Center request.
// The page must not show secret-ops.
window.fetch = async (input, init) => {
  const url = String(input);

  if (!url.includes("/api/v1/help/articles")) {
    return window.__helpOriginalFetch(input, init);
  }

  return new Response("secret-ops", {
    status: 502,
    headers: {
      "content-type": "text/plain",
    },
  });
};
```

The recorded Arabic screen showed “تعذّر تحميل مقالات المساعدة.” and “إعادة المحاولة”. `secret-ops` was not in the document. The page does not show the HTTP status. The currency FAQ was still present.

Restore the original fetch before activating retry. If this line runs before the empty-demo paste, `__helpOriginalFetch` will be missing. Reload `/help` and repeat from the real-list language change in that case.

```javascript
// Real API again. Then activate إعادة المحاولة on the page.
window.fetch = window.__helpOriginalFetch;
```

The recorded retry kept the payments category and showed “المدفوعات بالجنيه المصري فقط”, not all five articles. A browser network disconnect was not produced. The client test for a thrown network error is named in the verification note.

## Article navigation and RTL

The payments article check is the populated demo above. Arabic and English share `egp-payments-overview`. Direction follows the catalogue: `rtl` for Arabic and `ltr` for English. Tag tokens do not change when the visible label changes.

Do the next two visits only after `window.fetch` is the original function. Otherwise the page can show the error stand-in instead of the article or the form.

Contact support from the Arabic list opens `/support/contact`. In the recorded session the heading was “التواصل مع الدعم”. The form included الاسم الكامل, البريد الإلكتروني, الموضوع, and إرسال الطلب. It was not submitted.

Open `http://localhost:5173/help/missing-article` after the catalogue can load. The recorded Arabic result was the heading “المقال غير موجود” and the sentence “لا يوجد مقال مساعدة يطابق missing-article.” The payments title was not used as a fallback. This is a missing slug, not the empty-catalogue sentence. The verification snapshot was taken after the page had settled, so it did not record a separate loading paint for this visit.

## Cleanup

Restore the real fetch if a stand-in is still installed, including when the demo stops early. Reloading the Help Center tab also drops the wrapper. The approved catalogue files should be unchanged.

```javascript
// Safe to run more than once after the empty-demo paste.
window.fetch = window.__helpOriginalFetch;
```

Stop the two servers when the demo is finished. In each PowerShell window, press Ctrl+C. The recorded verification stopped both processes on purpose. That stop is not a failed Help Center request.

Do not leave the stand-in in place for the next person who uses the same tab.

## Automated tests and build

Run these from a third PowerShell window, or after stopping the demo servers. The results are the recorded ones. They were not repeated for `a8b1613`.

Backend tests. `npm test` runs `node --test --test-concurrency=1 tests/*.test.js` through npm, so the glob is not left to PowerShell. `tests/integration/` is outside this script.

```powershell
# Full backend script, including Help Center and the existing health tests.
Set-Location "C:\Users\samag\Desktop\Freelancing program\MIU-freelance-platform\backend"
npm test
```

Recorded result: 62 passed, 0 failed, `duration_ms` 18139.9449. The count includes Help Center tests and the existing health, taxonomy, and seed tests.

Help Center frontend tests. PowerShell does not expand a glob passed to `node`, so pass the test files explicitly. This is the same set as the recorded 44-test run.

```powershell
# Help Center folder only. This does not run the rest of the frontend suite.
Set-Location "C:\Users\samag\Desktop\Freelancing program\MIU-freelance-platform\frontend"
node --test --test-concurrency=1 `
  src/features/help/__tests__/getHelpArticles.test.js `
  src/features/help/__tests__/helpCatalogueView.test.js `
  src/features/help/__tests__/helpCopy.test.js `
  src/features/help/__tests__/helpIntegration.test.js `
  src/features/help/__tests__/helpPages.test.js `
  src/features/help/__tests__/ticketLabels.test.js `
  src/features/help/__tests__/validateSupport.test.js
```

Recorded result: 44 passed, 0 failed, `duration_ms` 33148.6529. Four of those tests are the integration file. They render with `renderToStaticMarkup` and do not click. The verification note separates them from the browser session.

The full frontend suite was last run in Stage 3 Part 4, before the final comment-only formatting of the integration file: 432 tests, 431 passed, 1 failed, about 458 seconds. The failure is `footer copy is from the approved frame and unknown policy destinations are not invented` in `frontend/src/components/navigation/publicShell.test.js`.

The verification note shows that this assertion already fails on `origin/main`. It was not fixed and was not re-run on a checked-out `main`. Stage 4 did not repeat the 432-test suite. The later 44-test run includes the formatted integration file.

Production build. This writes `frontend/dist` and does not start the proxy.

```powershell
# Last recorded build command. It was not run again for this handover.
Set-Location "C:\Users\samag\Desktop\Freelancing program\MIU-freelance-platform\frontend"
npm run build
```

The last recorded build was Stage 3 Part 4. Vite 8.3.2 transformed 2308 modules in 2.90 seconds and exited 0. The main script was `dist/assets/index-DjCKQMIK.js` at 1,026.00 kB (gzip 280.60 kB). CSS was 387.21 kB (gzip 66.68 kB). Vite warned that a chunk exceeds 500 kB.

Stage 4 did not run the build again. Later edits were comments in the integration test, which is not in the production bundle. Documentation commits after that build were not a reason to claim a new build.

## FAQ and support fixtures

FAQ questions still come from `frontend/src/data/fixtures/help.js` and still pass through `t()`. They are not in `GET /api/v1/help/articles`. An empty article response can leave a FAQ on the page. Search and category chips filter FAQs separately from articles.

`/support/contact` still renders the existing support form. Submission is the simulated Member 3 path. The recorded demo opened the form and did not submit it. Committee assignment is not part of M4-01.

## Arabic draft and the shared API contract

Arabic article text and Help Center chrome are the assistant-authored draft described in [Localization](../03-DESIGN/LOCALIZATION.md). The API reports `translationStatus: "draft"` for Arabic and `approved` for English. The screens do not display those words. OD-12 remains open. This handover does not approve the translation.

[API Contracts](../04-ARCHITECTURE/API_CONTRACTS.md) still describes proposed endpoints and does not list this route. Phase 2 assigns Member 3 to review Member 4’s endpoint. That review is not recorded. Pagination, a single validation summary, and rate limiting remain open contract decisions.

The implemented envelope is `{ data }` on success and `{ error: { code, message, details } }` on failure. Health stays a flat object. Those shapes are specified in the architecture note.

## Development proxy and deployment

The proxy is `server.proxy` in `frontend/vite.config.js`. It forwards `/api` to `http://localhost:3099` with `changeOrigin: true` only while `npm run dev` is running.

`npm run preview` and a deployed static build do not forward `/api`. Opening the built files in a browser does not repeat this demo. A deployed frontend must be given a host for `GET /api/v1/help/articles`. This assignment does not add that host, a production environment file, or a process manager.

## Integration notes

- Member 1 owns the shared Express shell, sessions, and the language provider. Help does not check a session. The provider’s `language` is what the Help screens send as `lang`.
- Register the Help router in `routes.js` before `notFoundHandler`. The architecture note explains why a later mount would not run.
- Member 3 owns tickets. Do not add article editing or a support write to this route. Do not submit the contact form as part of this demo.
- The list page and the article page each fetch the catalogue. There is no shared client cache.
- Category IDs are stable, so a selected chip survives a language change while the list stays mounted. Navigating to an article and back mounts the list again and clears that chip. Retry does not clear it.
- Restore `window.fetch` before treating the page as the real catalogue. The stand-in is not a server flag and must not be committed.
- The pre-existing footer test is outside this assignment. Do not change `publicShell.test.js` to make the Help Center demo pass.
- The endpoint still needs the Member 3 contract review named in the Phase 2 plan. This demo does not record that review.

## M4-01 delivery checklist

| Check | State |
| --- | --- |
| `GET /api/v1/help/articles` serves the static list without an account | Recorded in the verification note |
| English and Arabic screen check, including direction | Recorded in the browser session |
| Populated list and empty list | Browser stand-in plus backend route test |
| Loading, error, retry, search, category, and Clear filters | Recorded in the browser session |
| Article slug, unknown slug, and untouched support form | Recorded in the browser session |
| Backend suite and Help Center frontend tests | 62 passed and 44 passed, as recorded |
| Architecture and this handover | Written. This file was not part of the recorded test run |
| Arabic approved and OD-12 closed | Open |
| Shared contract reviewed by Member 3 | Open |
| Production host for the built frontend | Open. The proxy is dev-only |
| SRS marked complete | Not done. A mock and a verification note do not close the requirement |

## Submission readiness

The M4-01 implementation, tests, verification note, and architecture note are on `m4/public-help`. This handover is the demo script for that work. It is ready for the team to review and to repeat the demo.

It is not a claim that the shared API contract is approved, that the Arabic draft is an approved translation, or that the SRS item is complete. The full frontend suite and the production build were not repeated after Stage 3 Part 4. The one full-suite failure is the pre-existing footer assertion. No pull request is created by this document.
