# Member 5 — Public student summary (M5-01)

Assignment: [Phase 2 work distribution](../05-DEVELOPMENT/PHASE2_WORK_DISTRIBUTION.md), Member 5 — "return M1's prepared public summary unchanged or 404; M2 calculates ratings".

## Endpoint

`GET /api/v1/students/:id/summary` — public, no session, read-only, `Cache-Control: no-store`.

```json
{
  "data": {
    "id": "…uuid…", "displayName": "Nour Fictional", "headline": "UI designer",
    "shortBio": "", "location": "", "skills": ["Figma"], "languages": [], "verified": true,
    "ratingSummary": { "count": 3, "averageRating": 4.33, "breakdown": { "1": 0, "2": 0, "3": 0, "4": 2, "5": 1 } }
  }
}
```

- The public fields come unchanged from Member 1's `getPublicStudentSummary` (`backend/src/features/profiles/publicSummary.js`), an allow-list: no email, rate, links or unpublished data.
- `ratingSummary` comes from Member 2's reviews service (`ratingSummary()`), the same numbers as `GET /students/:id/reviews`. Hidden reviews are not counted; with no reviews, `averageRating` is `null`.
- Missing, unpublished, suspended, non-student and malformed ids all return the same `404 NOT_FOUND`.

## Code

| File | Purpose |
| --- | --- |
| `backend/src/modules/students/` | `students.service.js` combines the two injected sources; `students.routes.js`; `index.js` wires M1's function and the reviews service. |
| `frontend/src/features/profiles/api/studentSummaryApi.js` | Calls the endpoint without credentials; `ready` / `not_found` / `error`; converts the rating to the page's `{ average, count, distribution }`. |
| `frontend/src/features/profiles/hooks/usePublicStudentSummary.js` | Loads it for the current id; aborts on change. |
| `StudentProfilePage.jsx` | For server (UUID) profiles, shows the real rating once loaded. Profile loading, not-found and error states stay Member 1's. Demo profiles are unchanged. |

## Tests

- Backend `tests/students.test.js`: real M1 function and real reviews service over in-memory data — public fields and rating, hidden review excluded, no reviews, one 404 for every unavailable case, no session needed.
- Frontend `src/features/profiles/__tests__/publicStudentSummary.test.js`: URL and credentials, response mapping, abort, shape validation, rating conversion.

## History

The first version (Marina Hanna, PR #57) built the route and screens against five hardcoded fictional students with invented ratings, because Member 1's function did not exist yet. Once Member 1's profiles and Member 2's reviews were merged, the cleanup (Mina) replaced the stand-in with the real sources, moved the response to the shared `{ data }` / error format, merged `main` (the profile page had since been connected to `GET /profiles/:id` by Member 1, so the page's own states were kept and only the rating is supplied here), and removed the duplicate Vite proxy.

## Open points

- The page still lists reviews from the Phase 1 review store; showing `GET /students/:id/reviews` there is the reviews screen integration (Member 2).
- The owner's own view also uses the summary, so an unpublished owner profile keeps the stored zero rating.
