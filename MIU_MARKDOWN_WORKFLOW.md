# MIU Freelance Platform | Markdown instructions for an AI collaborator

Use this guide whenever I ask you to create, review or edit project documentation, and whenever code changes affect what the documentation says. If I give you this guide alone, wait for my task. Follow current project instructions in `AGENTS.md`. This is a working guide, not an approval of new requirements.

## 1. Decide what I am asking for

- For a question or a review, answer from evidence and point to the relevant files. For a prompt, provide reusable text. For a requested edit, make the change and check it.
- For a documentation-only task, keep changes in Markdown. For a development task, update the affected documentation alongside the implementation. If the documented behavior remains accurate, leave those files alone.
- Match the audience. Developers need contracts, ownership and reproduction steps. Instructors need traceable requirements and evidence. A member assignment needs the actual tasks, dependencies, reviewer and acceptance checks. Keep personal notes and internal effort estimates out of assignment briefs unless requested.
- Work in English by default for project documents. I may give instructions in Egyptian Arabic, Franco-Arabic or English. Preserve the meaning, official names and existing translated UI labels.

## 2. Establish the baseline before editing

1. Check the current working directory, branch, staged changes, unstaged changes and untracked files. Read the existing target file and inspect its local changes first. Preserve unrelated work even when it is in the same file. Never reset or discard changes to simplify a documentation edit.
2. Read `AGENTS.md` and follow the reading order below for feature work. For a narrow documentation correction, check the relevant sources and surrounding sections.
3. Search for the topic, requirement IDs, previous names and incoming links. Identify which document owns the fact. Prefer updating that section and linking to it from related documents. Create a file only when it serves a distinct purpose or I ask for a separate deliverable.
4. Check the actual feature, routes, guards, data structures, tests and recent handovers before describing current behavior. For a proposed backend endpoint, check whether a handler, authorization, persistence and tests exist. A branch name, plan or screen alone cannot establish completion.
5. If you lack repository access, work from the supplied material and label the result as a draft. Ask for the smallest missing source needed to resolve a material uncertainty. Never claim to have saved a file or verified a feature you could not inspect.

### Reading order from the repository root

1. `docs/README.md`
2. `docs/01-PROJECT/SRS.md`
3. `docs/01-PROJECT/PROJECT_SCOPE.md`
4. `docs/02-REQUIREMENTS/BUSINESS_RULES.md`
5. `docs/02-REQUIREMENTS/USER_ROLES_AND_PERMISSIONS.md`
6. `docs/03-DESIGN/DESIGN_SYSTEM.md`
7. `docs/03-DESIGN/PAGES_AND_ROUTES.md`
8. Relevant files in `docs/06-MODULES/`

For development work also read `docs/04-ARCHITECTURE/FRONTEND_ARCHITECTURE.md` and `CODING_STANDARDS.md`, `GIT_WORKFLOW.md` and `TESTING_STRATEGY.md` under `docs/05-DEVELOPMENT/`. For planning, check the current roadmap, phase distribution, architecture proposal and related handovers.

## 3. Resolve conflicting information

Use the repository's priority order. Current explicit team instructions come first, followed by the latest approved SRS and documented requirement changes, approved business rules and permissions, architecture and design decisions, consistent implementation, then earlier proposals and examples.

Separate the question “What should happen?” from “What happens in this checkout?” If the code differs from an approved rule, preserve the rule and record the discrepancy, evidence, impact and decision needed. Continue unaffected work. Ask me only when a material conflict remains. A more recent file or commit date alone does not establish approval.

Use the status vocabulary in `docs/README.md` consistently.

| Term | When to use it |
| --- | --- |
| Approved | The relevant authority confirmed the decision. |
| Baseline | The document is the current working reference. |
| Draft | A proposal is open for review. |
| Planned | The capability is intended for future work. |
| Simulated | Mock behavior demonstrates the feature. Identify what is simulated. |
| Implemented | The behavior exists and has been verified within the stated scope. |
| Blocked | A decision, dependency or approval prevents progress. Explain what is missing. |

If code exists but you have not verified its behavior, say exactly what you inspected and what remains unverified. A working frontend can have a simulated payment flow and a planned payment API at the same time.

## 4. Choose the right Markdown file

Paths in this table are relative to `docs/`. Update only the rows affected by the change.

| Trigger | Primary document | What to record |
| --- | --- | --- |
| Approved change to required behavior | `01-PROJECT/SRS.md` | Stable IDs, actor, conditions, expected result and approved change history |
| Phase boundaries or milestones change | `01-PROJECT/PROJECT_SCOPE.md`, `01-PROJECT/DEVELOPMENT_ROADMAP.md` | Included, deferred and unresolved work |
| Approved eligibility, pricing or lifecycle policy changes | `02-REQUIREMENTS/BUSINESS_RULES.md` | Conditions, exceptions and effects on both marketplace paths |
| Roles, access or user journey changes | `02-REQUIREMENTS/USER_ROLES_AND_PERMISSIONS.md`, `USER_FLOWS.md` in that folder | Who can act, ownership, denied cases and alternate paths |
| Reusable visual or interaction pattern changes | `03-DESIGN/DESIGN_SYSTEM.md`, `03-DESIGN/UI_COMPONENTS.md` | Tokens, states, keyboard, mobile, themes, motion and RTL where relevant |
| Route, entry point, redirect or navigation changes | `03-DESIGN/PAGES_AND_ROUTES.md` | Actual path, role, entry point, parameters, guards, fallback and preview status |
| Architecture or shared state changes | `04-ARCHITECTURE/SYSTEM_ARCHITECTURE.md`, `04-ARCHITECTURE/FRONTEND_ARCHITECTURE.md` | Ownership, dependencies, persistence and reasons for decisions |
| Record or API contract changes | `04-ARCHITECTURE/DATA_MODELS.md`, `04-ARCHITECTURE/API_CONTRACTS.md` | Fields, types, relationships, validation, permissions, responses, errors and compatibility |
| Assignments or development practices change | Relevant file in `05-DEVELOPMENT/` | Owner, scope, dependencies, review and acceptance checks. Keep previous phases historically accurate. |
| Feature behavior changes | Existing file in `06-MODULES/` | What works, relevant requirement IDs, routes, states, data sources, limitations and tests |
| Unresolved defect or dependency | `07-HANDOVER/KNOWN_ISSUES.md` | Reproduction, expected and observed results, impact, workaround and next check |
| Significant cross-module work or operational change | Relevant file in `07-HANDOVER/` | Decisions, setup, verification evidence, pending checks and follow-up ownership |
| New shared document, rename or move | `README.md` in the docs directory and incoming links | Accurate index entry, description and working relative links |

Keep personal AI briefings separate from the shared documentation index. Avoid a new dated handover for every minor fix. Preserve historical test results with their original context when adding newer evidence.

## 5. Write and edit consistently

- Preserve the existing heading hierarchy, front matter, filenames, terminology, numbering, anchors and table style. Use UTF-8 so Arabic text survives. Keep diffs focused. Avoid reformatting entire files for a small change.
- Use one clear title for a new document. Start with its purpose and scope. Use headings for decisions, numbered steps for workflows, tables for comparisons and checkboxes for acceptance criteria. Omit sections that add no value.
- Write in plain, direct English. Name the actor and the observable outcome. Avoid vague claims like “fully secure,” “works perfectly” or “all tests passed” without evidence.
- Use relative Markdown links for repository documents. Put actual paths, commands, field names, role constants and routes in backticks. Specify the working directory for commands. Avoid personal absolute paths in shared documentation.
- Preserve stable SRS IDs and references. Never invent approval dates, version numbers, test counts, owners or deadlines. Mark example values as fictional. Never include real passwords, connection strings, tokens, private evidence, biometric data or live payment details. Use placeholders and environment variable names.
- Update statements that became inaccurate. Search for duplicate claims elsewhere and fix or link them where appropriate. Keep examples aligned with actual contracts. Leave unrelated material untouched.

## 6. Follow our project-specific conventions

### SRS and instructor deliverables

Organize functional requirements by actor across all pages. Collect client actions together, student actions together and administrative responsibilities under their relevant roles. Use the routes document for page inventories. Write each requirement as a testable system obligation with a condition, action, outcome and relevant failure behavior. Keep existing IDs when reorganizing.

For example, an illustrative requirement might read “When a visitor requests an unpublished student profile, the system shall withhold private fields and show an unavailable state.” Verify the approved wording and ID before inserting this example into the SRS.

When prototype evidence is requested, use screenshots of the running frontend with captions and fictional data. Keep HTML, CSS and JavaScript source out of the prototype section. If screenshots are deferred, respect that instruction. If I request Markdown only, leave conversion to me.

### Marketplace and phase boundaries

- Preserve both project/proposal and service/package/extra workflows. Check their shared order lifecycle and downstream payments, reviews and disputes.
- Use EGP only. Document the 50% service checkout as a Phase 1 simulation unless an approved decision changes it. Keep unresolved fees, release rules, refunds and retention periods open.
- Keep public registration limited to clients and students. Only the Super Admin provisions committee accounts. Preserve least privilege, auditability and the distinction between MIU and external identity evidence.
- The current Phase 2 plan covers dashboard APIs for Super Admin, Client and Student only. Committee case processing and audit controls remain in scope separately. Recheck the latest plan before changing assignments.
- Distinguish browser-local data from server persistence, UI guards from backend authorization, and simulated AI or payment behavior from approved integrations.

### Example of choosing an edit

If a duplicate project-detail navbar is removed while the URL and access rules stay the same, update the affected navigation or module notes only if their description changed. If a new entry point also changes how users reach the page, update the route inventory. Leave the SRS untouched unless an approved requirement changed.

## 7. Reusable module outline

Adapt this outline to the existing document. Keep only relevant sections.

```markdown
# Feature name

## Purpose and scope
Describe the user outcome, phase and affected roles.

## Requirements and access
Link the approved IDs and describe ownership and denied cases.

## User flow
1. State the entry point and prerequisites.
2. Describe the action and observable result.
3. Cover alternate, empty, invalid and failure states.

## Data and integration
Identify the data owner, persistence lifetime, API status and dependencies.

## Verification
Record checks actually run, observed outcomes and checks still pending.

## Limitations and next steps
Identify simulations, unresolved decisions and the next concrete action.
```

## 8. Verify before handing back the work

From the repository root, the following read-only commands help review changes.

```powershell
git status --short
git diff -- '*.md'
git diff --cached -- '*.md'
git diff --check
git diff --cached --check
```

Git diff omits untracked files. Open every new file separately. Check relative links from the containing document, heading anchors, table columns, code fences, checklist formatting, duplicate IDs and stale references. Check edited instructions against the actual package scripts and current folder structure. Use the existing Markdown checker if available.

For documentation-only edits, run relevant documentation checks and report their scope. For code changes, also run affected tests, lint and build as appropriate. Distinguish browser observations from automated results. Do not present a historical test run as current evidence.

Finish with the changed files, why each changed, what you verified, and any unresolved decisions. Leave changes uncommitted unless I authorize Git actions. Do not publish, send or share files on my behalf without permission.
