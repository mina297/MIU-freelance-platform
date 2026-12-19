const { randomUUID } = require("node:crypto");
const { AppError } = require("../../shared/errors");
const { checkAssessment, createMockProvider } = require("./provider");
const { DOCUMENT_BY_ROLE, CONSENT_VERSION, DECISION_OUTCOMES, REVIEWER_OUTCOMES, UUID, parseSubmit, parseDecision } = require("./verification.validation");

const COMMITTEE = "VERIFICATION";
const SUBJECT = "VerificationCase";
const ACTIVE = ["PENDING", "ESCALATED"];
const MAX_ATTEMPTS = 3;
const EVIDENCE_RETENTION_DAYS = 30;

const notFound = () => new AppError(404, "NOT_FOUND", "Verification case not found.");
const conflict = () => new AppError(409, "CONFLICT", "The case changed. Reload and try again.");

// Identity verification workflow. Review, assignment and escalation reuse the shared
// ReviewCase system (cases service); this module owns the applicant's submission, the
// attempt history and the decision that updates User.verificationStatus. Every state
// change, its ReviewCase history row, the user's status and the audit event commit in one
// transaction. Evidence is a simulated descriptor only: no image or biometric data is
// accepted, stored or returned, and every response says it is simulated.
function createVerificationService({ prisma, audit, cases, provider = createMockProvider(), notifications = null }) {
  const present = (c) => ({
    attempt: c.attempt,
    status: c.status,
    documentType: c.documentType,
    submittedAt: c.createdAt,
    reviewedAt: c.reviewedAt ?? null,
  });

  async function activeCase(db, userId) {
    return db.verificationCase.findFirst({ where: { userId, status: { in: ACTIVE } } });
  }

  async function submitOnce(user, input, assessment) {
    return prisma.$transaction(async (tx) => {
      // Serialises this account's submissions: a concurrent request waits here, then sees
      // the case this one created.
      await tx.user.updateMany({ where: { id: user.id }, data: { updatedAt: new Date() } });
      const existing = await activeCase(tx, user.id);
      if (existing) return { created: false, case: existing };
      const account = await tx.user.findUnique({ where: { id: user.id }, select: { verificationStatus: true } });
      const latest = await tx.verificationCase.findFirst({ where: { userId: user.id }, orderBy: { attempt: "desc" } });
      if (account?.verificationStatus === "APPROVED" || latest?.status === "APPROVED") {
        throw new AppError(409, "ALREADY_VERIFIED", "This account is already verified.");
      }
      if (latest && latest.status !== "RESUBMISSION_REQUESTED") {
        throw new AppError(409, "RESUBMISSION_NOT_REQUESTED", "A reviewer must request a resubmission before you can submit again.");
      }
      if (latest?.attempt >= MAX_ATTEMPTS) throw new AppError(409, "ATTEMPT_LIMIT_REACHED", "The attempt limit was reached. Human review is required.");
      const id = randomUUID();
      const attempt = (latest?.attempt ?? 0) + 1;
      const now = new Date();
      const created = await tx.verificationCase.create({
        data: {
          id,
          userId: user.id,
          attempt,
          documentType: input.documentType,
          status: "PENDING",
          consentVersion: CONSENT_VERSION,
          consentAcceptedAt: now,
          evidence: {
            simulated: assessment.simulated,
            ...(user.role === "CLIENT" ? { clientAffiliation: input.clientAffiliation ?? null, affiliationMethod: input.clientAffiliation ? "SELF_DECLARED" : null } : {}),
            provider: assessment.provider,
            faceAndDocumentInFrame: input.faceAndDocumentInFrame,
            signals: assessment.signals,
          },
        },
      });
      await cases.open(tx, {
        committee: COMMITTEE,
        subjectType: SUBJECT,
        subjectId: id,
        summary: `Identity verification, attempt ${attempt} (${input.documentType}${assessment.simulated ? ", simulated evidence" : ""})`,
        actorId: user.id,
        dedupeKey: `verification:${id}`,
      });
      await tx.user.updateMany({ where: { id: user.id }, data: { verificationStatus: "PENDING" } });
      await audit.record(tx, { actorId: user.id, action: "verification.submitted", targetType: SUBJECT, targetId: id, reason: `attempt ${attempt}` });
      return { created: true, case: created };
    });
  }

  // Shared by reviewer and Super Admin decisions. Runs inside the caller's transaction.
  async function applyDecision(tx, { actor, reviewCase, vc, outcome, reason, final, notify }) {
    const escalating = outcome === "ESCALATED";
    const fromReview = final ? "ESCALATED" : "ASSIGNED";
    const guard = final ? { id: reviewCase.id, status: "ESCALATED" } : { id: reviewCase.id, status: "ASSIGNED", assigneeId: actor.id };
    const reviewData = escalating
      ? { status: "ESCALATED", escalationReason: reason, escalatedAt: new Date() }
      : { status: "RESOLVED", outcome, decisionReason: reason, decidedById: actor.id, resolvedAt: new Date() };
    if ((await tx.reviewCase.updateMany({ where: guard, data: reviewData })).count !== 1) throw conflict();
    const now = new Date();
    const moved = await tx.verificationCase.updateMany({
      where: { id: vc.id, status: final ? "ESCALATED" : "PENDING" },
      data: { status: outcome, reviewerId: actor.id, decisionReason: escalating ? null : reason, reviewedAt: escalating ? null : now,
        evidenceDeleteAfter: ["APPROVED", "REJECTED"].includes(outcome) ? new Date(now.getTime() + EVIDENCE_RETENTION_DAYS * 86400000) : null },
    });
    if (moved.count !== 1) throw conflict();
    if (["APPROVED", "REJECTED"].includes(outcome)) await tx.verificationCase.updateMany({ where: { userId: vc.userId, evidenceDeletedAt: null }, data: { evidenceDeleteAfter: new Date(now.getTime() + EVIDENCE_RETENTION_DAYS * 86400000) } });
    await tx.user.updateMany({ where: { id: vc.userId }, data: { verificationStatus: outcome } });
    const action = escalating ? "escalated" : final ? "final_decision" : "resolved";
    await tx.reviewCaseEvent.create({ data: { caseId: reviewCase.id, actorId: actor.id, action, fromStatus: fromReview, toStatus: escalating ? "ESCALATED" : "RESOLVED", reason: `${outcome}: ${reason}` } });
    await audit.record(tx, { actorId: actor.id, action: `verification.${escalating ? "escalated" : "decided"}`, targetType: SUBJECT, targetId: vc.id, reason: `${outcome}: ${reason}` });
    if (notify) await notify(tx, { userId: vc.userId, kind: "VERIFICATION_UPDATED", eventKey: `verification:${vc.id}:${outcome}` });
  }

  async function loadVerificationCase(db, reviewCase) {
    if (reviewCase.subjectType !== SUBJECT || !UUID.test(reviewCase.subjectId)) throw notFound();
    const vc = await db.verificationCase.findUnique({ where: { id: reviewCase.subjectId } });
    if (!vc) throw notFound();
    return vc;
  }

  // The reviewer sees only what the review needs (FR-VC05): the applicant's name and role,
  // document type, attempt history and the labelled-simulated evidence. No email, no
  // account, finance or marketplace data. Viewing it is itself audited.
  async function detail(actorId, reviewCase) {
    const vc = await loadVerificationCase(prisma, reviewCase);
    const [applicant, attempts, events] = await Promise.all([
      prisma.user.findUnique({ where: { id: vc.userId }, select: { firstName: true, lastName: true, role: true } }),
      prisma.verificationCase.findMany({ where: { userId: vc.userId, NOT: { id: vc.id } }, orderBy: { attempt: "asc" } }),
      prisma.reviewCaseEvent.findMany({ where: { caseId: reviewCase.id }, orderBy: { createdAt: "asc" } }),
    ]);
    // Fail closed: if the access cannot be recorded, nothing is returned.
    await audit.record(prisma, { actorId, action: "verification.evidence_viewed", targetType: SUBJECT, targetId: vc.id });
    return {
      id: reviewCase.id,
      caseStatus: reviewCase.status,
      verification: {
        id: vc.id,
        attempt: vc.attempt,
        status: vc.status,
        documentType: vc.documentType,
        submittedAt: vc.createdAt,
        applicant: { name: `${applicant.firstName} ${applicant.lastName}`.trim(), role: applicant.role },
        // No approved method distinguishes an MIU-connected client from an external one, and
        // a visual match does not prove university affiliation. Never claim either.
        affiliation: { method: vc.evidence.affiliationMethod ?? null, declared: vc.evidence.clientAffiliation ?? null, verified: false, note: "Self-declaration is not proof of MIU affiliation." },
        // Reported by the provider that produced it. Only a simulated provider carries the notice.
        evidence: { ...vc.evidence, ...(vc.evidenceDeletedAt ? { deletedAt: vc.evidenceDeletedAt, notice: "Evidence was deleted under the 30-day retention policy." } : vc.evidence.simulated ? { notice: "Simulated capture. No real document, face or biometric data exists." } : {}) },
        documentPath: documentPath(applicant.role, vc.documentType),
        previousAttempts: attempts.map((a) => ({ attempt: a.attempt, status: a.status, decisionReason: a.decisionReason ?? null, reviewedAt: a.reviewedAt ?? null })),
      },
      history: events.map((e) => ({ action: e.action, from: e.fromStatus, to: e.toStatus, reason: e.reason, at: e.createdAt })),
      simulated: vc.evidence.simulated === true,
    };
  }

  // The client route is a stopgap: see PROVISIONAL_NOTE. Students are not provisional.
  const documentPath = (role, type) => ({ requiredDocumentType: type ?? DOCUMENT_BY_ROLE[role], allowedDocumentTypes: role === "CLIENT" ? ["MIU_ID", "GOVERNMENT_ID"] : ["MIU_STUDENT_ID"], requiresClientAffiliation: role === "CLIENT", provisional: false, note: null });

  return {
    // Applicant: create the next attempt, or return the one already active (a retry or a
    // double click creates nothing new).
    async submit(user, body) {
      const input = parseSubmit(body);
      if (DOCUMENT_BY_ROLE[user.role] === undefined) throw new AppError(403, "FORBIDDEN", "You do not have access to this resource.");
      const expected = user.role === "CLIENT" ? (input.clientAffiliation === "MIU" ? "MIU_ID" : "GOVERNMENT_ID") : DOCUMENT_BY_ROLE[user.role];
      if (user.role === "STUDENT" && input.clientAffiliation !== undefined) throw new AppError(422, "VALIDATION_ERROR", "Client affiliation is not accepted for students.");
      if (input.documentType !== expected) {
        throw new AppError(422, "DOCUMENT_TYPE_NOT_ALLOWED", `This account must present ${DOCUMENT_BY_ROLE[user.role]}.`);
      }
      if (input.faceAndDocumentInFrame !== true) throw new AppError(422, "CAPTURE_INCOMPLETE", "Show your face and the document together in one view.");
      // Called before the transaction so no external call ever holds a database lock. A
      // provider failure creates nothing.
      const assessment = checkAssessment(await provider.assess({ documentType: input.documentType, faceAndDocumentInFrame: input.faceAndDocumentInFrame }));
      let result;
      try {
        result = await submitOnce(user, input, assessment);
      } catch (error) {
        if (error?.code !== "P2002") throw error;
        // Lost a race with a concurrent submission: report the case that won.
        const existing = await activeCase(prisma, user.id);
        if (!existing) throw error;
        result = { created: false, case: existing };
      }
      return { created: result.created, data: present(result.case), simulated: result.case.evidence?.simulated === true };
    },

    async me(user) {
      if (DOCUMENT_BY_ROLE[user.role] === undefined) throw new AppError(403, "FORBIDDEN", "You do not have access to this resource.");
      const rows = await prisma.verificationCase.findMany({ where: { userId: user.id }, orderBy: { attempt: "asc" } });
      const latest = rows[rows.length - 1] ?? null;
      const account = await prisma.user.findUnique({ where: { id: user.id }, select: { verificationStatus: true } });
      const approved = account?.verificationStatus === "APPROVED" || latest?.status === "APPROVED";
      return {
        data: {
          status: latest ? latest.status : "NOT_SUBMITTED",
          accountVerificationStatus: account?.verificationStatus ?? user.verificationStatus,
          requiredDocumentType: DOCUMENT_BY_ROLE[user.role],
          documentPath: documentPath(user.role),
          canSubmit: !approved && (!latest || latest.status === "RESUBMISSION_REQUESTED") && (latest?.attempt ?? 0) < MAX_ATTEMPTS,
          policy: { maxAttempts: MAX_ATTEMPTS, evidenceRetentionDays: EVIDENCE_RETENTION_DAYS, attemptsRemaining: Math.max(0, MAX_ATTEMPTS - (latest?.attempt ?? 0)) },
          // Only the reason a reviewer chose to share with the applicant, never reviewer ids.
          decisionReason: latest && ["REJECTED", "RESUBMISSION_REQUESTED"].includes(latest.status) ? latest.decisionReason : null,
          attempts: rows.map(present),
          affiliation: { method: latest?.evidence?.affiliationMethod ?? null, declared: latest?.evidence?.clientAffiliation ?? null, verified: false, note: "Self-declaration is not proof of MIU affiliation." },
        },
        simulated: provider.simulated,
      };
    },

    reviewerList: (user, query) => cases.reviewerList(user, COMMITTEE, query),

    async reviewerGet(user, id) {
      const reviewCase = await cases.loadAssigned(prisma, user, COMMITTEE, id);
      return { data: await detail(user.id, reviewCase) };
    },

    async adminGet(actor, id) {
      if (!UUID.test(id)) throw notFound();
      const reviewCase = await prisma.reviewCase.findUnique({ where: { id } });
      if (!reviewCase || reviewCase.committee !== COMMITTEE) throw notFound();
      return { data: await detail(actor.id, reviewCase) };
    },

    // Assigned reviewer: approve, reject, request resubmission, or escalate.
    async decide(user, id, body) {
      const { outcome: requestedOutcome, reason } = parseDecision(body, { allowed: REVIEWER_OUTCOMES });
      const notify = notifications ? await notifications.prepare(prisma) : null;
      return prisma.$transaction(async (tx) => {
        const reviewCase = await cases.loadAssigned(tx, user, COMMITTEE, id);
        const vc = await loadVerificationCase(tx, reviewCase);
        const outcome = requestedOutcome === "RESUBMISSION_REQUESTED" && vc.attempt >= MAX_ATTEMPTS ? "ESCALATED" : requestedOutcome;
        const done = outcome === "ESCALATED" ? reviewCase.status === "ESCALATED" : reviewCase.status === "RESOLVED" && reviewCase.outcome === outcome;
        if (done && vc.status === outcome) return { data: { id: reviewCase.id, status: vc.status, attempt: vc.attempt } };
        if (reviewCase.status !== "ASSIGNED" || vc.status !== "PENDING") throw new AppError(409, "INVALID_STATE", "Only an assigned, pending case can be decided.");
        await applyDecision(tx, { actor: user, reviewCase, vc, outcome, reason, final: false, notify });
        return { data: { id: reviewCase.id, status: outcome, attempt: vc.attempt } };
      });
    },

    // Super Admin: final decision on a case a reviewer escalated.
    async adminDecide(actor, id, body) {
      const { outcome, reason } = parseDecision(body, { allowed: DECISION_OUTCOMES });
      if (!UUID.test(id)) throw notFound();
      const notify = notifications ? await notifications.prepare(prisma) : null;
      return prisma.$transaction(async (tx) => {
        const reviewCase = await tx.reviewCase.findUnique({ where: { id } });
        if (!reviewCase || reviewCase.committee !== COMMITTEE) throw notFound();
        const vc = await loadVerificationCase(tx, reviewCase);
        if (outcome === "RESUBMISSION_REQUESTED" && vc.attempt >= MAX_ATTEMPTS) throw new AppError(409, "ATTEMPT_LIMIT_REACHED", "Choose a final decision after the attempt limit.");
        if (reviewCase.status === "RESOLVED" && reviewCase.decidedById === actor.id && vc.status === outcome) return { data: { id: reviewCase.id, status: vc.status, attempt: vc.attempt } };
        if (reviewCase.status !== "ESCALATED" || vc.status !== "ESCALATED") throw new AppError(409, "INVALID_STATE", "Only escalated cases need a Super Admin decision.");
        await applyDecision(tx, { actor, reviewCase, vc, outcome, reason, final: true, notify });
        return { data: { id: reviewCase.id, status: outcome, attempt: vc.attempt } };
      });
    },
  };
}

module.exports = { createVerificationService, COMMITTEE, SUBJECT };
