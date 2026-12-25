const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { once } = require("node:events");
const { test, after } = require("node:test");
const express = require("express");
const { assertTestDatabase } = require("../../scripts/test-database-env");
assert.equal(process.env.NODE_ENV, "test");
assertTestDatabase(process.env.DATABASE_URL);
const prisma = require("../../src/config/prisma");
const { createCasesService } = require("../../src/modules/cases/cases.service");
const { createAuditWriter } = require("../../src/modules/audit/audit.service");
const { createVerificationService } = require("../../src/modules/verification/verification.service");
const { createVerificationRouter } = require("../../src/modules/verification/verification.routes");
const { createAdminCasesRouter } = require("../../src/modules/cases/cases.routes");
const { createRequireCommittee } = require("../../src/middleware/committee");
const { errorHandler, notFoundHandler } = require("../../src/middleware/errorHandler");

const created = { users: [], cases: [] };
after(async () => {
  const ids = created.users;
  await prisma.auditEvent.deleteMany({ where: { OR: [{ actorId: { in: ids } }, { targetId: { in: created.cases } }] } });
  const reviewCases = await prisma.reviewCase.findMany({ where: { subjectId: { in: created.cases } }, select: { id: true } });
  await prisma.auditEvent.deleteMany({ where: { targetId: { in: reviewCases.map((c) => c.id) } } });
  await prisma.reviewCaseEvent.deleteMany({ where: { caseId: { in: reviewCases.map((c) => c.id) } } });
  await prisma.reviewCase.deleteMany({ where: { id: { in: reviewCases.map((c) => c.id) } } });
  await prisma.verificationCase.deleteMany({ where: { userId: { in: ids } } });
  await prisma.committeeAccount.deleteMany({ where: { userId: { in: ids } } });
  await prisma.user.deleteMany({ where: { id: { in: ids } } });
  await prisma.$disconnect();
});

async function user(role, extra = {}) {
  const id = randomUUID();
  const row = await prisma.user.create({
    data: { id, firstName: "Fictional", lastName: role, email: `ver-${id}@example.test`, passwordHash: "not-a-real-hash", role, ...extra },
  });
  created.users.push(id);
  if (role === "COMMITTEE") await prisma.committeeAccount.create({ data: { userId: id, committee: extra.committee ?? "VERIFICATION", createdById: id } });
  return row;
}
const committeeMember = async (committee = "VERIFICATION") => {
  const id = randomUUID();
  const row = await prisma.user.create({ data: { id, firstName: "Fictional", lastName: "Reviewer", email: `rev-${id}@example.test`, passwordHash: "not-a-real-hash", role: "COMMITTEE" } });
  created.users.push(id);
  await prisma.committeeAccount.create({ data: { userId: id, committee, createdById: id } });
  return row;
};

// Test harness only: identifies the caller from a header, like attachSessionUser would
// from a session cookie. Role, status and committee still come from the database.
function build({ audit = createAuditWriter() } = {}) {
  const cases = createCasesService({ prisma, audit });
  const service = createVerificationService({ prisma, audit, cases });
  const requireCommittee = createRequireCommittee((userId) => prisma.committeeAccount.findUnique({ where: { userId } }));
  const app = express();
  app.use(express.json());
  app.use(async (req, res, next) => {
    const id = req.get("x-test-user");
    if (id) {
      const row = await prisma.user.findUnique({ where: { id } });
      if (row) req.user = { id: row.id, role: row.role, accountStatus: row.accountStatus, verificationStatus: row.verificationStatus };
    }
    next();
  });
  app.use(createAdminCasesRouter(cases));
  app.use(createVerificationRouter({ service, requireCommittee }));
  app.use(notFoundHandler);
  app.use(errorHandler);
  return { app, cases, service };
}

async function serve(app) {
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const base = `http://127.0.0.1:${server.address().port}`;
  const call = async (as, method, path, body) => {
    const response = await fetch(base + path, {
      method,
      headers: { "content-type": "application/json", ...(as ? { "x-test-user": as.id } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: response.status, body: await response.json().catch(() => null) };
  };
  return { call, close: () => new Promise((resolve) => server.close(resolve)) };
}

const studentSubmission = { documentType: "MIU_STUDENT_ID", consentAccepted: true, capture: { faceAndDocumentInFrame: true } };
const clientSubmission = { documentType: "GOVERNMENT_ID", consentAccepted: true, capture: { faceAndDocumentInFrame: true } };

async function submitAndAssign(http, admin, applicant, reviewer, body = studentSubmission) {
  const submitted = await http.call(applicant, "POST", "/verification/cases", body);
  assert.equal(submitted.status, 201);
  const reviewCase = await prisma.reviewCase.findFirst({ where: { committee: "VERIFICATION", subjectType: "VerificationCase", subjectId: (await prisma.verificationCase.findFirst({ where: { userId: applicant.id }, orderBy: { attempt: "desc" } })).id } });
  created.cases.push(reviewCase.subjectId);
  const assigned = await http.call(admin, "POST", `/admin/cases/${reviewCase.id}/assign`, { assigneeId: reviewer.id });
  assert.equal(assigned.status, 200);
  return reviewCase;
}

test("MIU-connected clients use MIU cards without gaining verified affiliation", async () => {
  const { app } = build(); const http = await serve(app);
  try {
    const client = await user("CLIENT"), admin = await user("ADMIN"), reviewer = await committeeMember();
    assert.equal((await http.call(client,"POST","/verification/cases",{...clientSubmission,clientAffiliation:"MIU"})).status,422);
    const review = await submitAndAssign(http,admin,client,reviewer,{...clientSubmission,documentType:"MIU_ID",clientAffiliation:"MIU"});
    const detail = (await http.call(reviewer,"GET",`/committee/verification/cases/${review.id}`)).body.data.verification;
    assert.equal(detail.documentType,"MIU_ID"); assert.equal(detail.affiliation.declared,"MIU");
    assert.equal(detail.affiliation.method,"SELF_DECLARED"); assert.equal(detail.affiliation.verified,false);
  } finally { await http.close(); }
});

test("three total attempts escalate instead of authorizing a fourth; final evidence expires after 30 days", async () => {
  const { app } = build(); const http = await serve(app);
  try {
    const student = await user("STUDENT"), admin = await user("ADMIN"), reviewer = await committeeMember();
    let review;
    for (let attempt=1;attempt<=3;attempt++) {
      review=await submitAndAssign(http,admin,student,reviewer);
      const result=await http.call(reviewer,"POST",`/committee/verification/cases/${review.id}/decision`,{outcome:"RESUBMISSION_REQUESTED",reason:"Fictional attempt review"});
      assert.equal(result.status,200); assert.equal(result.body.data.status,attempt===3?"ESCALATED":"RESUBMISSION_REQUESTED");
    }
    assert.equal((await http.call(student,"GET","/verification/me")).body.data.canSubmit,false);
    assert.equal((await http.call(student,"POST","/verification/cases",studentSubmission)).body.data.attempt,3);
    assert.equal(await prisma.verificationCase.count({where:{userId:student.id}}),3);
    assert.equal((await http.call(admin,"POST",`/admin/verification/cases/${review.id}/decision`,{outcome:"RESUBMISSION_REQUESTED",reason:"Fictional fourth attempt"})).status,409);
    assert.equal((await http.call(admin,"POST",`/admin/verification/cases/${review.id}/decision`,{outcome:"REJECTED",reason:"Fictional final review"})).status,200);
    const vc=await prisma.verificationCase.findUnique({where:{id:review.subjectId}});
    assert.equal(vc.evidenceDeleteAfter.getTime()-vc.reviewedAt.getTime(),30*86400000);
    const {createDeliveryWorker}=require("../../src/modules/communication/deliveryWorker");
    const worker=createDeliveryWorker({prisma,userId:student.id,now:()=>new Date(vc.evidenceDeleteAfter.getTime()+1),emailEnabled:()=>false,remindersEnabled:()=>false});
    await worker.expireEvidence(); await worker.expireEvidence();
    const deleted=await prisma.verificationCase.findUnique({where:{id:vc.id}});
    assert.deepEqual(deleted.evidence,{simulated:true,redacted:true}); assert.ok(deleted.evidenceDeletedAt);
    assert.equal(deleted.status,"REJECTED"); assert.equal(deleted.decisionReason,"Fictional final review");
    assert.equal(await prisma.auditEvent.count({where:{targetId:vc.id,action:"verification.evidence_deleted"}}),1);
    assert.equal(await prisma.verificationCase.count({where:{userId:student.id,evidenceDeletedAt:null}}),0,"earlier attempts follow the final decision retention date");
  } finally { await http.close(); }
});

test("submission creates one pending case, one review case and an audit event; retries create nothing new", async () => {
  const { app } = build();
  const http = await serve(app);
  try {
    const student = await user("STUDENT");
    const first = await http.call(student, "POST", "/verification/cases", studentSubmission);
    assert.equal(first.status, 201);
    assert.equal(first.body.created, true);
    assert.equal(first.body.simulated, true);
    assert.equal(first.body.data.attempt, 1);
    assert.equal(first.body.data.status, "PENDING");
    const replay = await http.call(student, "POST", "/verification/cases", studentSubmission);
    assert.equal(replay.status, 200);
    assert.equal(replay.body.created, false);
    assert.equal(await prisma.verificationCase.count({ where: { userId: student.id } }), 1);
    const row = await prisma.verificationCase.findFirst({ where: { userId: student.id } });
    created.cases.push(row.id);
    assert.equal(await prisma.reviewCase.count({ where: { subjectId: row.id, committee: "VERIFICATION" } }), 1);
    assert.equal(await prisma.auditEvent.count({ where: { targetId: row.id, action: "verification.submitted" } }), 1);
    assert.equal(row.evidence.simulated, true);
    assert.ok(!JSON.stringify(row.evidence).includes("data:image"));
    assert.equal((await prisma.user.findUnique({ where: { id: student.id } })).verificationStatus, "PENDING");
    const me = await http.call(student, "GET", "/verification/me");
    assert.equal(me.body.data.status, "PENDING");
    assert.equal(me.body.data.canSubmit, false);
    assert.equal(me.body.data.requiredDocumentType, "MIU_STUDENT_ID");
    assert.equal(me.body.data.affiliation.method, null);
    assert.ok(!JSON.stringify(me.body).includes("reviewerId"));
  } finally { await http.close(); }
});

test("concurrent duplicate submissions create exactly one active case", async () => {
  const { app } = build();
  const http = await serve(app);
  try {
    const student = await user("STUDENT");
    const results = await Promise.all(Array.from({ length: 8 }, () => http.call(student, "POST", "/verification/cases", studentSubmission)));
    assert.ok(results.every((r) => r.status === 200 || r.status === 201), JSON.stringify(results.map((r) => r.status)));
    assert.equal(results.filter((r) => r.status === 201).length, 1);
    assert.equal(await prisma.verificationCase.count({ where: { userId: student.id } }), 1);
    const row = await prisma.verificationCase.findFirst({ where: { userId: student.id } });
    created.cases.push(row.id);
    assert.equal(await prisma.reviewCase.count({ where: { subjectId: row.id } }), 1);
  } finally { await http.close(); }
});

test("the database refuses a second active case for the same user even if the service is bypassed", async () => {
  const student = await user("STUDENT");
  const data = (attempt, status) => ({ userId: student.id, attempt, documentType: "MIU_STUDENT_ID", status, consentVersion: "x", consentAcceptedAt: new Date(), evidence: { simulated: true } });
  const first = await prisma.verificationCase.create({ data: data(1, "PENDING") });
  created.cases.push(first.id);
  await assert.rejects(prisma.verificationCase.create({ data: data(2, "ESCALATED") }), (e) => e.code === "P2002");
  await prisma.verificationCase.update({ where: { id: first.id }, data: { status: "RESUBMISSION_REQUESTED" } });
  const second = await prisma.verificationCase.create({ data: data(2, "PENDING") });
  created.cases.push(second.id);
  await assert.rejects(prisma.verificationCase.create({ data: data(2, "REJECTED") }), (e) => e.code === "P2002"); // attempt numbers are unique
  await assert.rejects(prisma.verificationCase.create({ data: data(0, "REJECTED") }));
});

test("submission rules: role/document match, strict body, authentication and account status", async () => {
  const { app } = build();
  const http = await serve(app);
  try {
    const student = await user("STUDENT");
    const client = await user("CLIENT");
    const admin = await user("ADMIN");
    const reviewer = await committeeMember();
    const suspended = await user("STUDENT", { accountStatus: "SUSPENDED" });
    assert.equal((await http.call(null, "POST", "/verification/cases", studentSubmission)).status, 401);
    assert.equal((await http.call(suspended, "POST", "/verification/cases", studentSubmission)).status, 403);
    assert.equal((await http.call(admin, "POST", "/verification/cases", studentSubmission)).status, 403);
    assert.equal((await http.call(reviewer, "POST", "/verification/cases", studentSubmission)).status, 403);
    assert.equal((await http.call(student, "POST", "/verification/cases", clientSubmission)).body.error.code, "DOCUMENT_TYPE_NOT_ALLOWED");
    assert.equal((await http.call(client, "POST", "/verification/cases", studentSubmission)).body.error.code, "DOCUMENT_TYPE_NOT_ALLOWED");
    const miuClient = await http.call(client, "POST", "/verification/cases", { ...clientSubmission, clientAffiliation: "MIU" });
    assert.match(miuClient.body.error.message, /MIU_ID/, "the message names the document this client must present");
    assert.equal((await http.call(student, "POST", "/verification/cases", { ...studentSubmission, consentAccepted: false })).status, 400);
    assert.equal((await http.call(student, "POST", "/verification/cases", { ...studentSubmission, image: "data:image/png;base64,AAAA" })).status, 400);
    assert.equal((await http.call(student, "POST", "/verification/cases", { ...studentSubmission, capture: { faceAndDocumentInFrame: false } })).body.error.code, "CAPTURE_INCOMPLETE");
    assert.equal(await prisma.verificationCase.count({ where: { userId: { in: [student.id, client.id, suspended.id] } } }), 0);
    // A client is never assumed to be external or MIU-connected: same neutral status for both.
    const clientMe = (await http.call(client, "GET", "/verification/me")).body.data;
    assert.equal(clientMe.affiliation.method, null);
    // The client route is flagged as a temporary, incomplete stopgap; the student route is not.
    assert.equal(clientMe.documentPath.provisional, false);
    assert.deepEqual(clientMe.documentPath.allowedDocumentTypes, ["MIU_ID", "GOVERNMENT_ID"]);
    assert.equal(clientMe.documentPath.note, null);
    assert.equal((await http.call(student, "GET", "/verification/me")).body.data.documentPath.provisional, false);
  } finally { await http.close(); }
});

test("a provider that is not configured fails closed: nothing is created and nothing is claimed", async () => {
  const { createExternalProviderPlaceholder } = require("../../src/modules/verification/provider");
  const audit = createAuditWriter();
  const cases = createCasesService({ prisma, audit });
  const service = createVerificationService({ prisma, audit, cases, provider: createExternalProviderPlaceholder("external") });
  const requireCommittee = createRequireCommittee((userId) => prisma.committeeAccount.findUnique({ where: { userId } }));
  const app = express();
  app.use(express.json());
  app.use(async (req, res, next) => { const row = await prisma.user.findUnique({ where: { id: req.get("x-test-user") } }); req.user = { id: row.id, role: row.role, accountStatus: row.accountStatus, verificationStatus: row.verificationStatus }; next(); });
  app.use(createVerificationRouter({ service, requireCommittee }));
  app.use(notFoundHandler);
  app.use(errorHandler);
  const http = await serve(app);
  try {
    const student = await user("STUDENT");
    const response = await http.call(student, "POST", "/verification/cases", studentSubmission);
    assert.equal(response.status, 503);
    assert.equal(response.body.error.code, "PROVIDER_UNAVAILABLE");
    assert.equal(await prisma.verificationCase.count({ where: { userId: student.id } }), 0);
    assert.equal((await prisma.user.findUnique({ where: { id: student.id } })).verificationStatus, "PENDING");
  } finally { await http.close(); }
});

test("reviewer journey: assignment, evidence access is audited, resubmission keeps the attempt history, then approval", async () => {
  const { app } = build();
  const http = await serve(app);
  try {
    const admin = await user("ADMIN");
    const reviewer = await committeeMember();
    const student = await user("STUDENT");
    const reviewCase = await submitAndAssign(http, admin, student, reviewer);
    const list = await http.call(reviewer, "GET", "/committee/verification/cases");
    assert.equal(list.status, 200);
    assert.ok(list.body.data.some((c) => c.id === reviewCase.id));
    const detail = await http.call(reviewer, "GET", `/committee/verification/cases/${reviewCase.id}`);
    assert.equal(detail.status, 200);
    assert.equal(detail.body.data.simulated, true);
    assert.equal(detail.body.data.verification.affiliation.method, null);
    assert.equal(detail.body.data.verification.applicant.role, "STUDENT");
    assert.equal(detail.body.data.verification.documentPath.provisional, false);
    assert.equal(detail.body.data.verification.evidence.provider, "mock");
    const text = JSON.stringify(detail.body);
    assert.ok(!text.includes(student.email) && !text.includes("passwordHash"), "no account data beyond the applicant's name and role");
    assert.equal(await prisma.auditEvent.count({ where: { actorId: reviewer.id, action: "verification.evidence_viewed" } }), 1);

    const resub = await http.call(reviewer, "POST", `/committee/verification/cases/${reviewCase.id}/decision`, { outcome: "RESUBMISSION_REQUESTED", reason: "Document edge is cut off." });
    assert.equal(resub.status, 200);
    assert.equal((await prisma.user.findUnique({ where: { id: student.id } })).verificationStatus, "RESUBMISSION_REQUESTED");
    const closed = await prisma.reviewCase.findUnique({ where: { id: reviewCase.id } });
    assert.equal(closed.status, "RESOLVED");
    assert.equal(closed.outcome, "RESUBMISSION_REQUESTED");
    // Replaying the same decision changes nothing; a conflicting one is refused.
    assert.equal((await http.call(reviewer, "POST", `/committee/verification/cases/${reviewCase.id}/decision`, { outcome: "RESUBMISSION_REQUESTED", reason: "Document edge is cut off." })).status, 200);
    assert.equal((await http.call(reviewer, "POST", `/committee/verification/cases/${reviewCase.id}/decision`, { outcome: "APPROVED", reason: "Changed my mind." })).status, 409);

    const me = await http.call(student, "GET", "/verification/me");
    assert.equal(me.body.data.status, "RESUBMISSION_REQUESTED");
    assert.equal(me.body.data.canSubmit, true);
    assert.equal(me.body.data.decisionReason, "Document edge is cut off.");

    const second = await http.call(student, "POST", "/verification/cases", studentSubmission);
    assert.equal(second.status, 201);
    assert.equal(second.body.data.attempt, 2);
    const attempts = await prisma.verificationCase.findMany({ where: { userId: student.id }, orderBy: { attempt: "asc" } });
    assert.deepEqual(attempts.map((a) => [a.attempt, a.status]), [[1, "RESUBMISSION_REQUESTED"], [2, "PENDING"]]);
    created.cases.push(attempts[1].id);
    assert.equal((await prisma.user.findUnique({ where: { id: student.id } })).verificationStatus, "PENDING");

    const reviewCase2 = await prisma.reviewCase.findFirst({ where: { subjectId: attempts[1].id } });
    await http.call(admin, "POST", `/admin/cases/${reviewCase2.id}/assign`, { assigneeId: reviewer.id });
    const approved = await http.call(reviewer, "POST", `/committee/verification/cases/${reviewCase2.id}/decision`, { outcome: "APPROVED", reason: "Simulated evidence acceptable." });
    assert.equal(approved.status, 200);
    assert.equal((await prisma.user.findUnique({ where: { id: student.id } })).verificationStatus, "APPROVED");
    const detail2 = await http.call(reviewer, "GET", `/committee/verification/cases/${reviewCase2.id}`);
    assert.deepEqual(detail2.body.data.verification.previousAttempts.map((a) => a.attempt), [1]);
    assert.equal((await http.call(student, "POST", "/verification/cases", studentSubmission)).body.error.code, "ALREADY_VERIFIED");
    assert.equal((await http.call(student, "GET", "/verification/me")).body.data.canSubmit, false);
    assert.equal(await prisma.auditEvent.count({ where: { actorId: reviewer.id, action: "verification.decided", targetId: attempts[1].id } }), 1);
  } finally { await http.close(); }
});

test("a rejected applicant cannot resubmit unless a reviewer requests it", async () => {
  const { app } = build();
  const http = await serve(app);
  try {
    const admin = await user("ADMIN");
    const reviewer = await committeeMember();
    const client = await user("CLIENT");
    const reviewCase = await submitAndAssign(http, admin, client, reviewer, clientSubmission);
    assert.equal((await http.call(reviewer, "POST", `/committee/verification/cases/${reviewCase.id}/decision`, { outcome: "REJECTED", reason: "Document unreadable." })).status, 200);
    assert.equal((await prisma.user.findUnique({ where: { id: client.id } })).verificationStatus, "REJECTED");
    const again = await http.call(client, "POST", "/verification/cases", clientSubmission);
    assert.equal(again.status, 409);
    assert.equal(again.body.error.code, "RESUBMISSION_NOT_REQUESTED");
    assert.equal(await prisma.verificationCase.count({ where: { userId: client.id } }), 1);
    const me = await http.call(client, "GET", "/verification/me");
    assert.equal(me.body.data.canSubmit, false);
    assert.equal(me.body.data.decisionReason, "Document unreadable.");
  } finally { await http.close(); }
});

test("access is limited: other committees, unassigned reviewers, applicants and anonymous callers are denied", async () => {
  const { app } = build();
  const http = await serve(app);
  try {
    const admin = await user("ADMIN");
    const reviewer = await committeeMember();
    const otherReviewer = await committeeMember();
    const finance = await committeeMember("FINANCE");
    const student = await user("STUDENT");
    const other = await user("STUDENT");
    const reviewCase = await submitAndAssign(http, admin, student, reviewer);
    const detail = `/committee/verification/cases/${reviewCase.id}`;
    assert.equal((await http.call(null, "GET", detail)).status, 401);
    for (const caller of [student, other, admin, finance]) assert.equal((await http.call(caller, "GET", detail)).status, 403);
    assert.equal((await http.call(otherReviewer, "GET", detail)).status, 404); // same committee, not assigned
    assert.equal((await http.call(finance, "POST", `${detail}/decision`, { outcome: "APPROVED", reason: "x" })).status, 403);
    assert.equal((await http.call(otherReviewer, "POST", `${detail}/decision`, { outcome: "APPROVED", reason: "x" })).status, 404);
    assert.equal((await http.call(student, "POST", `${detail}/decision`, { outcome: "APPROVED", reason: "self approval" })).status, 403);
    assert.equal((await http.call(reviewer, "GET", `/committee/verification/cases/${randomUUID()}`)).status, 404);
    assert.equal((await http.call(reviewer, "GET", "/committee/verification/cases/not-a-uuid")).status, 404);
    // A suspended reviewer loses access immediately.
    await prisma.user.update({ where: { id: reviewer.id }, data: { accountStatus: "SUSPENDED" } });
    assert.equal((await http.call(reviewer, "GET", detail)).status, 403);
    await prisma.user.update({ where: { id: reviewer.id }, data: { accountStatus: "ACTIVE" } });
    assert.equal((await prisma.user.findUnique({ where: { id: student.id } })).verificationStatus, "PENDING");
    assert.equal(await prisma.auditEvent.count({ where: { action: "verification.evidence_viewed", actorId: { in: [finance.id, otherReviewer.id, student.id, other.id, admin.id] } } }), 0);
    // The reviewer queue only lists this reviewer's cases.
    const queue = await http.call(otherReviewer, "GET", "/committee/verification/cases");
    assert.equal(queue.body.data.length, 0);
  } finally { await http.close(); }
});

test("escalation: the reviewer cannot decide again, the generic admin decision is blocked, the Super Admin decides", async () => {
  const { app } = build();
  const http = await serve(app);
  try {
    const admin = await user("ADMIN");
    const reviewer = await committeeMember();
    const student = await user("STUDENT");
    const reviewCase = await submitAndAssign(http, admin, student, reviewer);
    const decision = `/committee/verification/cases/${reviewCase.id}/decision`;
    assert.equal((await http.call(reviewer, "POST", decision, { outcome: "ESCALATED", reason: "Needs a second opinion." })).status, 200);
    assert.equal((await prisma.user.findUnique({ where: { id: student.id } })).verificationStatus, "ESCALATED");
    assert.equal((await prisma.reviewCase.findUnique({ where: { id: reviewCase.id } })).status, "ESCALATED");
    assert.equal((await http.call(reviewer, "POST", decision, { outcome: "APPROVED", reason: "Trying anyway." })).status, 409);
    // An escalated case is still the user's one active case: no new attempt can be opened.
    const replay = await http.call(student, "POST", "/verification/cases", studentSubmission);
    assert.equal(replay.status, 200);
    assert.equal(replay.body.created, false);
    // The generic case decision would resolve the case without updating the applicant.
    const generic = await http.call(admin, "POST", `/admin/cases/${reviewCase.id}/decision`, { outcome: "NO_ACTION_REQUIRED", reason: "x" });
    assert.equal(generic.status, 409);
    assert.equal((await prisma.reviewCase.findUnique({ where: { id: reviewCase.id } })).status, "ESCALATED");
    for (const caller of [reviewer, student]) assert.equal((await http.call(caller, "POST", `/admin/verification/cases/${reviewCase.id}/decision`, { outcome: "APPROVED", reason: "x" })).status, 403);
    assert.equal((await http.call(admin, "POST", `/admin/verification/cases/${reviewCase.id}/decision`, { outcome: "ESCALATED", reason: "x" })).status, 400);
    const final = await http.call(admin, "POST", `/admin/verification/cases/${reviewCase.id}/decision`, { outcome: "APPROVED", reason: "Super Admin reviewed the simulated evidence." });
    assert.equal(final.status, 200);
    assert.equal((await prisma.user.findUnique({ where: { id: student.id } })).verificationStatus, "APPROVED");
    assert.equal((await prisma.reviewCase.findUnique({ where: { id: reviewCase.id } })).status, "RESOLVED");
    assert.equal((await http.call(admin, "POST", `/admin/verification/cases/${reviewCase.id}/decision`, { outcome: "APPROVED", reason: "again" })).status, 200); // idempotent replay
    assert.equal((await http.call(admin, "POST", `/admin/verification/cases/${reviewCase.id}/decision`, { outcome: "REJECTED", reason: "conflict" })).status, 409);
    const history = await prisma.reviewCaseEvent.findMany({ where: { caseId: reviewCase.id }, orderBy: { createdAt: "asc" } });
    assert.deepEqual(history.map((e) => e.action), ["opened", "assigned", "escalated", "final_decision"]);
  } finally { await http.close(); }
});

test("a failed audit write rolls the whole decision back", async () => {
  const real = createAuditWriter();
  const failing = { record: (db, event) => (event.action === "verification.decided" ? Promise.reject(new Error("audit unavailable")) : real.record(db, event)) };
  const { app } = build({ audit: failing });
  const http = await serve(app);
  try {
    const admin = await user("ADMIN");
    const reviewer = await committeeMember();
    const student = await user("STUDENT");
    const reviewCase = await submitAndAssign(http, admin, student, reviewer);
    const response = await http.call(reviewer, "POST", `/committee/verification/cases/${reviewCase.id}/decision`, { outcome: "APPROVED", reason: "Should not persist." });
    assert.equal(response.status, 500);
    assert.equal((await prisma.user.findUnique({ where: { id: student.id } })).verificationStatus, "PENDING");
    assert.equal((await prisma.verificationCase.findFirst({ where: { userId: student.id } })).status, "PENDING");
    const unchanged = await prisma.reviewCase.findUnique({ where: { id: reviewCase.id } });
    assert.equal(unchanged.status, "ASSIGNED");
    assert.equal(unchanged.outcome, null);
  } finally { await http.close(); }
});

test("conflicting concurrent decisions: exactly one wins and every record agrees", async () => {
  const { app } = build();
  const http = await serve(app);
  try {
    const admin = await user("ADMIN");
    const reviewer = await committeeMember();
    const student = await user("STUDENT");
    const reviewCase = await submitAndAssign(http, admin, student, reviewer);
    const path = `/committee/verification/cases/${reviewCase.id}/decision`;
    const results = await Promise.all([
      http.call(reviewer, "POST", path, { outcome: "APPROVED", reason: "a" }),
      http.call(reviewer, "POST", path, { outcome: "REJECTED", reason: "b" }),
      http.call(reviewer, "POST", path, { outcome: "RESUBMISSION_REQUESTED", reason: "c" }),
      http.call(reviewer, "POST", path, { outcome: "ESCALATED", reason: "d" }),
    ]);
    const winners = results.filter((r) => r.status === 200);
    assert.equal(winners.length, 1, JSON.stringify(results.map((r) => r.status)));
    assert.ok(results.filter((r) => r.status !== 200).every((r) => r.status === 409));
    const outcome = winners[0].body.data.status;
    assert.equal((await prisma.user.findUnique({ where: { id: student.id } })).verificationStatus, outcome);
    assert.equal((await prisma.verificationCase.findFirst({ where: { userId: student.id } })).status, outcome);
    const final = await prisma.reviewCase.findUnique({ where: { id: reviewCase.id } });
    assert.equal(outcome === "ESCALATED" ? final.status : final.outcome, outcome === "ESCALATED" ? "ESCALATED" : outcome);
    assert.equal(await prisma.auditEvent.count({ where: { targetId: (await prisma.verificationCase.findFirst({ where: { userId: student.id } })).id, action: { in: ["verification.decided", "verification.escalated"] } } }), 1);
  } finally { await http.close(); }
});
