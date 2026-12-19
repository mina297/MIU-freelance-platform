
---
title: Business Rules
type: business-rules
status: baseline-with-open-decisions
tags: [MIU, business-rules]
---

# MIU Freelance Platform — Business Rules

## Approved Member 1 follow-up decisions

Current explicit team direction permits MIU-connected and external clients.
Self-declared affiliation selects MIU_ID/GOVERNMENT_ID in the simulated review
workflow, without proving affiliation or bypassing review. Students continue
with MIU_STUDENT_ID. Three submission attempts total are allowed; a request
for another submission on attempt three escalates to senior human review.
A final APPROVED/REJECTED decision starts a 30-day retention period for all
attempt evidence; deletion preserves necessary decision/audit history.
These decisions resolve the corresponding previously open workflow choices,
without authorizing real biometric processing. See
[implementation and remaining boundaries](../07-HANDOVER/MEMBER1_PROVIDERS_AND_POLICY.md).

## Purpose

This document records the operational rules that govern the marketplace.

Rules supported by SRS v1.1 are distinguished from recommendations that still require approval.

## 1. Confirmed Platform Rules

### BR-01 — Two Marketplace Models

The platform must support:
- Client-posted projects with student proposals
- Student-published services with packages and extras

### BR-02 — EGP Only

All budgets, proposals, service prices, transactions, fees, refunds, and escrow records use EGP.

There is no currency selector or converter.

### BR-03 — Public Registration

Public registration is available for Student and Client accounts.

Committee and Super Admin accounts are not created through public registration.

### BR-04 — Committee Provisioning

The Super Admin creates committee accounts and assigns their role.

### BR-05 — Role Restrictions

A committee accesses only its authorized data and actions.

### BR-06 — Verification Requirement

Students must complete the required verification process before restricted marketplace actions.

External clients must complete applicable government-ID verification.

### BR-07 — Proposal Information

A proposal includes:
- Proposed EGP price
- Delivery time
- Cover message
- Permitted attachments

### BR-08 — Service Information

Students can publish predefined services with packages and permitted extras.

### BR-09 — Client Proposal Review

Clients can compare, shortlist, accept, and reject proposals.

### BR-10 — Financial Safety

Phase 1 payments and escrow are simulated or sandbox demonstrations.

Real funds are not collected or held.

The current frontend checkout task explicitly demonstrates initial funding of
50% of an agreed service price, held in mock escrow, with the other 50% remaining
unpaid. Success changes the service to In Progress and payment to Partially Paid
— Escrow Held; it does not complete work, release funds or charge the remainder.
This applies to the frontend demonstration only; production installment and fee
policies are not inferred. See [Checkout and Payment UI](../06-MODULES/CHECKOUT_PAYMENT_UI.md).

Team decision for the sandbox demonstration (not an approved production policy): the
backend funds an order in two equal instalments (first half when work starts, second
half on acceptance; an odd piastre goes to the first), and the platform keeps a 10%
fee of the agreed price, deducted from the student's payout at release. See
[Payments and Escrow](../06-MODULES/PAYMENTS_AND_ESCROW.md).

### BR-11 — Reviews

Reviews follow completed work when platform rules permit.

### BR-12 — Administrative Accountability

Administrative and committee actions must be traceable through appropriate audit records.

### BR-13 — Human Oversight

AI-assisted verification, moderation, and other consequential outputs must support human review or escalation.

### BR-14 — Final Escalations

The Super Admin makes final decisions on cases escalated beyond committee authority.

## 2. Proposed Implementation Rules

These are design recommendations, not separately approved SRS decisions.

### PR-01 — Stable Record Ownership

A user may edit only records they own, unless an administrative permission explicitly allows another action.

### PR-02 — Valid Financial Amounts

Prices and budgets should be positive EGP amounts.

### PR-03 — Proposal Selection

A standard project should have only one accepted primary proposal at a time unless a multi-hire feature is separately approved.

### PR-04 — Review Eligibility

Review submission should be associated with an eligible completed order.

### PR-05 — Status Validation

State changes should follow defined workflows rather than allowing arbitrary status editing.

### PR-06 — Audit Details

Sensitive actions should record:
- Actor
- Action
- Timestamp
- Target record
- Reason
- Previous and resulting status, where appropriate

### PR-07 — Sensitive Data Minimization

Only authorized reviewers should access required identity evidence.

## 3. Decisions Still Needed

| Topic | Open Question |
|---|---|
| Proposal budget | Warn or block proposals outside the published budget? |
| Service packages | Exact allowed packages and extra-pricing constraints? |
| Proposal edits | Until what precise event can an open proposal be edited? |
| Project cancellation | What happens when a funded project is cancelled? |
| Revisions | Is there a maximum number of revisions? |
| Platform fees | What commission percentage or fee structure applies? |
| Refund authority | Which financial decisions require Super Admin approval? |
| Dispute time limits | What response deadlines apply? |
| Verification | What evidence retention and resubmission limits apply? |
| Messaging | Are conversations allowed before an order begins? |
| Reviews | Can users edit a published review, and for how long? |
| Provider choices | Which AI, identity, translation, and payment services will be selected? |

Do not silently turn these questions into mandatory rules.

## 4. Rule Change Procedure

When a business rule changes:

1. Record the decision.
2. Identify affected functional requirements.
3. Update the corresponding user flows.
4. Update module specifications.
5. Update tests and mock fixtures.
6. Obtain approval from the relevant decision maker.

## Related Documents

- [SRS](../01-PROJECT/SRS.md)
- [User Roles](USER_ROLES_AND_PERMISSIONS.md)
- [User Flows](USER_FLOWS.md)
