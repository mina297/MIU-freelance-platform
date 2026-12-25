# QA test cases — 25 December 2026

Final results of every scripted case. Full context is in the [QA report](../QA_REPORT_2026-12-25.md). RBAC is summarised per identity.

## Role and endpoint matrix (API)

| Identity | Passed | Failed |
|---|---|---|
| VISITOR | 121 | 0 |
| STUDENT | 121 | 0 |
| CLIENT | 121 | 0 |
| ADMIN | 121 | 0 |
| VERIFICATION | 121 | 0 |
| MARKETPLACE | 121 | 0 |
| FINANCE | 121 | 0 |
| SUPPORT | 121 | 0 |
| AIQ | 121 | 0 |

## Project marketplace, payments and concurrency (API)

| Case | Check | Result |
|---|---|---|
| PRJ-01 | draft created; clientId/status from body ignored | Pass |
| PRJ-02 | draft hidden from others | Pass |
| PRJ-03 | incomplete draft cannot publish | Pass |
| PRJ-BVA-title120 | boundary title120 | Pass |
| PRJ-BVA-title121 | boundary title121 | Pass |
| PRJ-BVA-budget0 | boundary budget0 | Pass |
| PRJ-BVA-budget-neg | boundary budget-neg | Pass |
| PRJ-BVA-budget.01 | boundary budget.01 | Pass |
| PRJ-BVA-budget3dp | boundary budget3dp | Pass |
| PRJ-BVA-budgetMax | boundary budgetMax | Pass |
| PRJ-BVA-budgetOver | boundary budgetOver | Pass |
| PRJ-BVA-badDate | boundary badDate | Pass |
| PRJ-BVA-badCat | boundary badCat | Pass |
| PRJ-BVA-badSkill | boundary badSkill | Pass |
| PRJ-BVA-dupSkill | boundary dupSkill | Pass |
| PRJ-BVA-exp | boundary exp | Pass |
| PRJ-BVA-strDeliv | boundary strDeliv | Pass |
| PRJ-04 | deadline today refused | Pass |
| PRJ-05 | publish | Pass |
| PRJ-06 | publish repeat idempotent | Pass |
| PRJ-07 | IDOR edit blocked | Pass |
| PRJ-08 | IDOR proposals list blocked | Pass |
| PRJ-09 | public detail without owner id | Pass |
| PRP-price0 | invalid price0 | Pass |
| PRP-neg | invalid neg | Pass |
| PRP-days0 | invalid days0 | Pass |
| PRP-days1.5 | invalid days1.5 | Pass |
| PRP-blank | invalid blank | Pass |
| PRP-long | invalid long | Pass |
| PRP-RACE | 8 concurrent submissions → one proposal | Pass |
| PRP-IDOR1 | other student cannot edit | Pass |
| PRP-IDOR2 | other client cannot decide | Pass |
| PRP-SL | shortlist | Pass |
| PRP-USL | unshortlist | Pass |
| PRP-RJ | reject | Pass |
| PRP-RJA | rejected cannot be accepted | Pass |
| ORD-RACE | 8 concurrent accepts → one order | Pass |
| ORD-TERMS | agreed terms snapshot in EGP | Pass |
| PRJ-10 | committed project cannot cancel | Pass |
| PRP-WD | accepted cannot withdraw | Pass |
| ORD-RACE2 | two different proposals accepted concurrently → one wins | Pass |
| PRP-LOSER | losing proposal state | Pass |
| DLV-01 | no delivery before payment | Pass |
| PAY-IDOR | other client cannot create intent | Pass |
| PAY-IDOR2 | other client cannot read escrow | Pass |
| PAY-RACE | 6 concurrent intents → one PaymentIntent, server amount | Pass |
| PAY-UNPAID | confirm before provider success refused | Pass |
| PAY-RESUME | opened-but-unpaid checkout can be resumed (canPay) | Pass |
| PAY-DECL | decline webhook recorded | Pass |
| PAY-DECL2 | declined attempt: order unpaid, retry allowed | Pass |
| PAY-DECL3 | cancel offered must match server | Pass |
| PAY-DECL4 | canCancel flag agrees with cancel endpoint after a decline | Pass |
| PAY-TAMP | tampered webhook amount not recorded | Pass |
| PAY-SETTLE | 10 concurrent confirms/webhooks → funded once | Pass |
| PAY-IDOR3 | other client cannot confirm | Pass |
| PAY-SIG | forged webhook rejected | Pass |
| PAY-2EARLY | second instalment not payable before acceptance | Pass |
| DLV-RACE | 5 concurrent deliveries → one | Pass |
| DLV-IDOR | other student blocked | Pass |
| DLV-CAN | cancel after delivery refused | Pass |
| REV-0 | revision needs reason | Pass |
| REV-1 | revision | Pass |
| REV-2 | cannot complete in revision | Pass |
| REV-3 | history preserved | Pass |
| RVW-0 | no review before completion | Pass |
| CMP-RACE | concurrent completes | Pass |
| CMP-1 | release pending, one ACCEPTED event, final due | Pass |
| RVW-1 | no review before final payment | Pass |
| FIN-1 | released; fee 10% half-up; payout+fee=total | Pass |
| RVW-B0 | rating bound 0 | Pass |
| RVW-B6 | rating bound 6 | Pass |
| RVW-B4.5 | rating bound 4.5 | Pass |
| RVW-B5 | rating bound 5 | Pass |
| RVW-Bnull | rating bound null | Pass |
| RVW-RACE | one review only | Pass |
| RVW-PUB | public review shows short name | Pass |
| REQ-1 | no notes on completed order | Pass |
| EARN | earnings sums | Pass |

## Services, refunds, disputes and provider outages (API)

| Case | Check | Result |
|---|---|---|
| SVC-01 | create draft | Pass |
| SVC-02 | draft not public | Pass |
| SVC-03 | draft not quotable | Pass |
| SVC-IDOR | other student cannot publish | Pass |
| SVC-04 | publish | Pass |
| SVC-05 | published must keep a package | Pass |
| SVC-06 | bad price | Pass |
| QTE-1 | server computes total | Pass |
| QTE-2 | duplicate extra refused | Pass |
| SO-KEY | idempotency key required | Pass |
| SO-RACE | 8 concurrent orders same key → one | Pass |
| SO-REUSE | key reuse with other selection refused | Pass |
| SO-SNAP | later price edit does not change the order | Pass |
| SO-STALE | archived package refused | Pass |
| SVC-DEL | ordered service cannot be deleted | Pass |
| SVC-PAUSE | pause | Pass |
| SO-PAUSED | paused not orderable | Pass |
| CAN-IDOR | other client cannot cancel | Pass |
| CAN-1 | cancel unpaid | Pass |
| CAN-2 | repeat cancel harmless | Pass |
| CAN-3 | cancelled not payable | Pass |
| CAN-4 | abandoned checkout: flags agree with server | Pass |
| REF-1 | 5 concurrent refunds → refunded once | Pass |
| REF-2 | provider refund failure keeps escrow HELD | Pass |
| REF-2b | provider refund failure answered as a clear 5xx | Pass |
| REF-3 | retry succeeds | Pass |
| REF-RACE | delivery during a refund: provider and ledger agree | Pass |
| DSP-0 | no dispute before funding | Pass |
| DSP-B | reason min 10 | Pass |
| DSP-1 | concurrent disputes | Pass |
| DSP-2 | one Finance case | Pass |
| DSP-3 | assign to finance | Pass |
| DSP-4 | finance reviewer sees the disputed order's money (FR-FC03) | Pass |
| DSP-5 | no cancel while disputed | Pass |
| DSP-6 | conflicting decisions → one | Pass |
| DSP-RELEASE | RELEASE totals | Pass |
| DSP-REFUND | REFUND totals | Pass |
| EXT-1 | Stripe outage on intent answered as clear 5xx | Pass |
| EXT-2 | retry after outage works | Pass |
| AMT-MIN | EGP 0.99 order refused before any money is taken, and still cancellable | Pass |

## Negative, injection, CSRF and header tests (API)

| Case | Check | Result |
|---|---|---|
| INJ | /projects q="' OR 1=1--" | Pass |
| INJ | /projects q="%' UNION SELECT * FROM \"User\"--" | Pass |
| INJ | /projects q="%" | Pass |
| INJ | /projects q="_" | Pass |
| INJ | /projects q="\\" | Pass |
| INJ | /projects q="&lt;script>" | Pass |
| INJ | /projects q="أحمد" | Pass |
| INJ | /projects q="\u0000" | Pass |
| INJ | /projects q="😀" | Pass |
| INJ | /services q="' OR 1=1--" | Pass |
| INJ | /services q="%' UNION SELECT * FROM \"User\"--" | Pass |
| INJ | /services q="%" | Pass |
| INJ | /services q="_" | Pass |
| INJ | /services q="\\" | Pass |
| INJ | /services q="&lt;script>" | Pass |
| INJ | /services q="أحمد" | Pass |
| INJ | /services q="\u0000" | Pass |
| INJ | /services q="😀" | Pass |
| INJ | /freelancers q="' OR 1=1--" | Pass |
| INJ | /freelancers q="%' UNION SELECT * FROM \"User\"--" | Pass |
| INJ | /freelancers q="%" | Pass |
| INJ | /freelancers q="_" | Pass |
| INJ | /freelancers q="\\" | Pass |
| INJ | /freelancers q="&lt;script>" | Pass |
| INJ | /freelancers q="أحمد" | Pass |
| INJ | /freelancers q="\u0000" | Pass |
| INJ | /freelancers q="😀" | Pass |
| LIKE | q=% treated as literal text, not match-all | Pass |
| QRY | page=0 | Pass |
| QRY | page=-1 | Pass |
| QRY | page=1.5 | Pass |
| QRY | page=abc | Pass |
| QRY | pageSize=0 | Pass |
| QRY | pageSize=51 | Pass |
| QRY | sort=evil | Pass |
| QRY | budgetMin=5&budgetMax=1 | Pass |
| QRY | budgetMin=-1 | Pass |
| QRY | page=99999999999999999999 | Pass |
| QRY | far page is empty, not an error | Pass |
| LOGIN-PAR | 16 parallel logins all succeed | Pass |
| NUL-project | NUL byte handled as client error | Pass |
| NUL-service | NUL byte handled as client error | Pass |
| NUL-report | NUL byte handled as client error | Pass |
| NUL-committee | NUL byte handled as client error | Pass |
| NUL-portfolio | NUL byte handled as client error | Pass |
| NUL-userSearch | NUL byte handled as client error | Pass |
| NUL-category | NUL byte handled as client error | Pass |
| NUL-audit | NUL byte handled as client error | Pass |
| NUL-register | NUL in name | Pass |
| NUL-login | NUL in email | Pass |
| JSON | POST /projects body {bad | Pass |
| JSON | POST /projects body [] | Pass |
| JSON | POST /projects body null | Pass |
| JSON | POST /projects body "x" | Pass |
| JSON | POST /projects body 123 | Pass |
| JSON | form body not crashing | Pass |
| BIG | oversized JSON → 413 | Pass |
| CHARSET | unsupported charset → 415 | Pass |
| ENC | unsupported encoding → 415 | Pass |
| URI | malformed URL → 400 | Pass |
| UUID | bad id → 404 | Pass |
| PROTO | prototype pollution harmless | Pass |
| OVF | delivery-day overflow is a client error | Pass |
| CSRF | POST /projects foreign origin → 403 | Pass |
| CSRF | POST /auth/logout foreign origin → 403 | Pass |
| CSRF | POST /users/me/profile foreign origin → 403 | Pass |
| CSRF | PATCH /notifications/preferences foreign origin → 403 | Pass |
| CSRF | cross-site fetch metadata → 403 | Pass |
| COOKIE | HttpOnly + SameSite=Lax | Pass |
| LEAK-1 | login returns no hash/version | Pass |
| HDR-1 | X-Powered-By not disclosed | Pass |
| HDR-2 | X-Content-Type-Options: nosniff on API | Pass |
| LEAK-2 | /projects exposes no email/hash | Pass |
| LEAK-2 | /services exposes no email/hash | Pass |
| LEAK-2 | /freelancers exposes no email/hash | Pass |
| LEAK-2 | /students/7a15b500-10fc-491e-9c59-216430e34c67/summary exposes no email/hash | Pass |
| LEAK-2 | /profiles/7a15b500-10fc-491e-9c59-216430e34c67 exposes no email/hash | Pass |
| LEAK-3 | admin list has no hashes | Pass |

## Verification, administration, committees, moderation (API)

| Case | Check | Result |
|---|---|---|
| VER-1 | not submitted | Pass |
| VER-2 | student must use MIU student ID | Pass |
| VER-3 | consent required | Pass |
| VER-4 | image data rejected | Pass |
| VER-RACE | 5 concurrent submissions → one case | Pass |
| VER-5 | unassigned case hidden from reviewer | Pass |
| VER-6 | wrong committee assignee refused | Pass |
| VER-7 | reviewer view minimal | Pass |
| VER-8.1 | resubmission requested | Pass |
| VER-9.1 | resubmit | Pass |
| VER-8.2 | resubmission requested | Pass |
| VER-9.2 | resubmit | Pass |
| VER-8.3 | third attempt escalates | Pass |
| VER-10 | generic decision refused | Pass |
| VER-11 | admin approves escalation | Pass |
| VER-12 | status approved on account | Pass |
| VER-13 | verified cannot resubmit | Pass |
| NTF-1 | verification notifications | Pass |
| VER-14 | MIU client must use MIU ID | Pass |
| VER-14b | error names the document actually required | Pass |
| VER-15 | external client | Pass |
| ADM-0 | client cannot change status | Pass |
| ADM-1 | reason required | Pass |
| ADM-2 | suspend | Pass |
| ADM-3 | suspended session dead immediately | Pass |
| ADM-4 | suspended cannot log in | Pass |
| ADM-5 | reactivate | Pass |
| ADM-6 | admin cannot ban self | Pass |
| ADM-7 | audited | Pass |
| COM-1 | create | Pass |
| COM-2 | duplicate email | Pass |
| COM-3 | change committee | Pass |
| COM-4 | public admin registration refused | Pass |
| COM-5 | committee activation by recovery link | Pass |
| COM-6 | activated committee member signs in | Pass |
| MOD-1 | report | Pass |
| MOD-2 | repeat report no duplicate | Pass |
| MOD-3 | reviewer sees content | Pass |
| MOD-4 | hidden review leaves public rating | Pass |
| MOD-5 | escalate | Pass |
| MOD-6 | final decision | Pass |
| ADM-D | dashboard totals consistent | Pass |

## Accounts, recovery, profiles, files, messaging, AI (API)

| Case | Check | Result |
|---|---|---|
| REG-pw7 | pw7 | Pass |
| REG-pw8 | pw8 | Pass |
| REG-pw129 | pw129 | Pass |
| REG-pwNoDigit | pwNoDigit | Pass |
| REG-mismatch | mismatch | Pass |
| REG-terms | terms | Pass |
| REG-studentMail | studentMail | Pass |
| REG-committee | committee | Pass |
| REG-extra | extra | Pass |
| REG-country | country | Pass |
| REG-RACE | concurrent same email → one account | Pass |
| LOG-1 | email normalised | Pass |
| LOG-2 | unknown and wrong password answers identical | Pass |
| LOG-3 | locked after 5 failures (429 + Retry-After) | Pass |
| SES-1 | lists sessions without tokens | Pass |
| SES-2 | logged-out cookie cannot be replayed | Pass |
| PWD-1 | wrong current | Pass |
| PWD-2 | reuse refused | Pass |
| PWD-3 | change | Pass |
| PWD-4 | sessions revoked | Pass |
| RCV-1 | no account enumeration | Pass |
| RCV-2 | bad token | Pass |
| RCV-3 | token single-use under concurrency | Pass |
| RCV-4 | new password works | Pass |
| GOO-1 | new Google user must register | Pass |
| GOO-2 | student needs MIU mail | Pass |
| GOO-3 | register + session | Pass |
| GOO-4 | forged credential | Pass |
| GOO-5 | no silent link by email | Pass |
| PRO-1 | optimistic locking: one of 3 concurrent saves | Pass |
| PRO-2 | javascript: link refused | Pass |
| PRO-3 | role injection refused | Pass |
| PRO-4 | private profile hidden | Pass |
| PF-1 | create | Pass |
| PF-2 | IDOR edit | Pass |
| PF-3 | fake image refused | Pass |
| PF-4 | upload | Pass |
| PF-5 | public image nosniff | Pass |
| PF-6 | over 5 MB → 413 | Pass |
| PF-7 | delete | Pass |
| PF-8 | deleted image gone | Pass |
| AV-1 | avatar | Pass |
| MSG-IDOR | outsider blocked | Pass |
| MSG-RACE | retry key → one message | Pass |
| MSG-SEQ | concurrent sends keep unique order | Pass |
| MSG-empty | length empty | Pass |
| MSG-2000 | length 2000 | Pass |
| MSG-2001 | length 2001 | Pass |
| MSG-NUL | NUL is a client error | Pass |
| ATT-1 | exe refused | Pass |
| ATT-2 | path name refused | Pass |
| ATT-3 | upload text | Pass |
| ATT-4 | unsent upload private to owner | Pass |
| ATT-5 | cannot attach another's upload | Pass |
| ATT-6 | participant downloads as attachment | Pass |
| ATT-7 | outsider download blocked | Pass |
| ATT-8 | storage outage → 503 | Pass |
| NTF-2 | message notifications | Pass |
| MSG-READ | mark read | Pass |
| AI-1 | consent required | Pass |
| AI-2 | 501 chars refused | Pass |
| AI-3 | system role injection refused | Pass |
| AI-4 | chat labelled automated | Pass |
| AI-5 | provider outage → 503 | Pass |
| AI-6 | rate limited | Pass |

## Persistence after restart and latency (API)

| Case | Check | Result |
|---|---|---|
| PER-1 | released order, payments and history survive a restart | Pass |
| PER-2 | catalogue survives a restart | Pass |
| PRF /projects | p95 under 1000 ms at 10 concurrent (NFR) | Pass |
| PRF /services | p95 under 1000 ms at 10 concurrent (NFR) | Pass |
| PRF /freelancers | p95 under 1000 ms at 10 concurrent (NFR) | Pass |
| PRF /orders?pageSize=20 | p95 under 1000 ms at 10 concurrent (NFR) | Pass |
| PRF /student/dashboard | p95 under 1000 ms at 10 concurrent (NFR) | Pass |
| PRF /client/dashboard | p95 under 1000 ms at 10 concurrent (NFR) | Pass |
| PRF /admin/dashboard | p95 under 1000 ms at 10 concurrent (NFR) | Pass |
| PRF /admin/users | p95 under 1000 ms at 10 concurrent (NFR) | Pass |
| PRF /earnings | p95 under 1000 ms at 10 concurrent (NFR) | Pass |
| PRF /users/me | p95 under 1000 ms at 10 concurrent (NFR) | Pass |

## Account journey (Chrome)

| Case | Check | Result |
|---|---|---|
| UI-REG-1 | mismatched password blocked with a message | Pass |
| UI-REG-2 | registration signs in and opens the profile | Pass |
| UI-LOG-1 | wrong password message | Pass |
| UI-LOG-2 | login | Pass |
| UI-LOG-3 | session survives refresh | Pass |
| UI-LOG-4 | logout ends the session | Pass |

## Marketplace journey (Chrome)

| Case | Check | Result |
|---|---|---|
| UI-PRJ-1 | incomplete form shows errors | Pass |
| UI-PRJ-2 | published through the UI and persisted | Pass |
| UI-PRJ-3 | category name shown, not an id | Pass |
| UI-PRP-1 | proposal sent | Pass |
| UI-ORD-1 | accept creates the order | Pass |
| UI-PAY-1 | declined card shows a message, nothing funded | Pass |
| UI-PAY-2 | retry pays exactly half once | Pass |
| UI-REV-1 | revision requested | Pass |
| UI-CMP-1 | order completed | Pass |
| UI-PAY-3 | final half releases escrow | Pass |
| UI-RVW-1 | client publishes a review after full payment (FR-C14) | Pass |
| UI-PAY-4 | student sees the released payout | Pass |

## Messaging, theme, navigation and assistant (Chrome)

| Case | Check | Result |
|---|---|---|
| UI-RVW-2 | published reviews listed on the public profile | Pass |
| UI-MSG-1 | message sent and rendered as text | Pass |
| UI-THM-1 | dark mode applies | Pass |
| UI-THM-2 | dark mode persists after refresh | Pass |
| UI-NAV-1 | side navigation selectable | Pass |
| UI-AI-1 | assistant opens | Pass |
| UI-ERR | no uncaught page errors in the journey | Pass |

## Errors, outages, keyboard, saved preferences (Chrome)

| Case | Check | Result |
|---|---|---|
| UI-ERR-1 | bad dashboard data shows a message, not a blank page | Pass |
| UI-ERR-1b | boundary message seen | Pass |
| UI-KEY / | 25 tabs: focus visible with a ring | Pass |
| UI-KEYT / | focus moves, no trap | Pass |
| UI-ERR-projects | 503 from the API shows an error with retry | Pass |
| UI-ERR-projects-retry | retry recovers | Pass |
| UI-ERR-2 | other pages keep working | Pass |
| UI-ERR-services | 503 from the API shows an error with retry | Pass |
| UI-ERR-services-retry | retry recovers | Pass |
| UI-KEY /login | 25 tabs: focus visible with a ring | Pass |
| UI-KEYT /login | focus moves, no trap | Pass |
| UI-ERR-dashboard | 503 from the API shows an error with retry | Pass |
| UI-ERR-dashboard-retry | retry recovers | Pass |
| UI-PREF-1 | student dark mode is saved and survives refresh | Pass |
| UI-ERR-orders | 503 from the API shows an error with retry | Pass |
| UI-ERR-orders-retry | retry recovers | Pass |
| UI-PREF-2 | public profile opens | Pass |
| UI-KEY /projects/new | 25 tabs: focus visible with a ring | Pass |
| UI-KEYT /projects/new | focus moves, no trap | Pass |
| UI-KEY /student/dashboard | 25 tabs: focus visible with a ring | Pass |
| UI-KEYT /student/dashboard | focus moves, no trap | Pass |
| UI-KEY-login | login with keyboard only | Pass |
| UI-KEY-menu | account menu opens by keyboard | Pass |
| UI-KEY-esc | Escape closes it and returns focus | Pass |
| UI-PERF-1 | homepage scroll ≥ 45 fps, CLS < 0.1 | Pass |
