// Local browser acceptance fixtures. Never resets shared test data or runtime DBs.
const fs = require("node:fs/promises");
const path = require("node:path");
const assert = require("node:assert/strict");
const { randomUUID, randomBytes } = require("node:crypto");
const { loadTestDatabaseEnv, assertTestDatabase } = require("./test-database-env");

Object.assign(process.env, loadTestDatabaseEnv());
assertTestDatabase(process.env.DATABASE_URL);
process.env.VERIFICATION_PROVIDER = "mock";
const prisma = require("../src/config/prisma");
const { hashPassword } = require("../src/features/auth/passwords");
const directory = process.env.VERIFICATION_JOURNEY_DIR;
assert.ok(directory && path.isAbsolute(directory), "Set an absolute VERIFICATION_JOURNEY_DIR for this run.");
const manifestPath = path.join(directory, "run.json");
const BASE = "http://127.0.0.1:3102";
const specification = {
  admin: ["ADMIN", "Journey", "Admin"],
  student: ["STUDENT", "Journey", "Student"],
  client: ["CLIENT", "Journey", "Client"],
  retry: ["STUDENT", "Journey", "Retry"],
  reviewer: ["COMMITTEE", "Journey", "Reviewer"],
  otherReviewer: ["COMMITTEE", "Journey", "OtherReviewer"],
  finance: ["COMMITTEE", "Journey", "Finance"],
};

async function readManifest() {
  const run = JSON.parse(await fs.readFile(manifestPath, "utf8"));
  assert.match(run.id, /^[a-f0-9-]{36}$/);
  assert.equal(run.database, process.env.DATABASE_URL, "Fixture database changed.");
  assert.deepEqual(Object.keys(run.users).sort(), Object.keys(specification).sort());
  for (const [key, user] of Object.entries(run.users)) {
    assert.match(user.id, /^[a-f0-9-]{36}$/);
    assert.equal(user.email, `journey-${run.id}-${key.toLowerCase()}@example.test`);
    assert.equal(user.role, specification[key][0]);
  }
  return run;
}

async function prepare() {
  await fs.mkdir(directory, { recursive: true });
  // Exclusive create prevents a repeat invocation from abandoning the previous run.
  const handle = await fs.open(manifestPath, "wx");
  const id = randomUUID();
  const run = {
    id, database: process.env.DATABASE_URL,
    password: `FictionalJourney-${randomBytes(12).toString("hex")}!`,
    rateLimitSecret: randomBytes(32).toString("hex"),
    baseline: await prisma.user.findMany({ select: { id: true, verificationStatus: true }, orderBy: { id: "asc" } }),
    users: Object.fromEntries(Object.entries(specification).map(([key, [role]]) => [key, {
      id: randomUUID(), email: `journey-${id}-${key.toLowerCase()}@example.test`, role,
    }])),
  };
  try {
    await handle.writeFile(JSON.stringify(run, null, 2));
  } finally { await handle.close(); }
  const passwordHash = await hashPassword(run.password);
  await prisma.$transaction(async tx => {
    for (const [key, user] of Object.entries(run.users)) {
      const [, firstName, lastName] = specification[key];
      await tx.user.create({ data: { ...user, firstName, lastName, passwordHash } });
      if (["STUDENT", "CLIENT"].includes(user.role)) await tx.profile.create({ data: {
        userId: user.id, data: { preferences: { language: "en", appearance: "light" } },
      } });
      if (user.role === "COMMITTEE") await tx.committeeAccount.create({ data: {
        userId: user.id, committee: key === "finance" ? "FINANCE" : "VERIFICATION", createdById: run.users.admin.id,
      } });
    }
  });
  console.log(`Prepared ${Object.keys(run.users).length} fictional accounts; preserved ${run.baseline.length} existing users. Run ${id}.`);
}

async function request(run, actor, method, route, body) {
  const login = await fetch(`${BASE}/api/v1/auth/login`, { method: "POST", headers: {
    "Content-Type": "application/json", Origin: BASE,
  }, body: JSON.stringify({ email: run.users[actor].email, password: run.password }) });
  assert.equal(login.status, 200, "Test actor login failed.");
  const cookie = login.headers.getSetCookie().map(item => item.split(";")[0]).join("; ");
  const res = await fetch(`${BASE}/api/v1${route}`, { method, headers: {
    "Content-Type": "application/json", Origin: BASE, cookie,
  }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  const data = await res.json();
  return { status: res.status, data };
}

async function assign(run) {
  const subjects = await prisma.verificationCase.findMany({ where: { userId: { in: Object.values(run.users).map(user => user.id) } }, select: { id: true } });
  const cases = await prisma.reviewCase.findMany({ where: {
    subjectType: "VerificationCase", subjectId: { in: subjects.map(item => item.id) }, status: "OPEN",
  }, select: { id: true } });
  for (const item of cases) {
    const result = await request(run, "admin", "POST", `/admin/cases/${item.id}/assign`, { assigneeId: run.users.reviewer.id });
    assert.equal(result.status, 200);
  }
  console.log(`Assigned ${cases.length} cases from this run only.`);
}

async function inspect(run) {
  const ids = Object.values(run.users).map(user => user.id);
  console.log(JSON.stringify({
    users: await prisma.user.findMany({ where: { id: { in: ids } }, select: { firstName: true, lastName: true, verificationStatus: true } }),
    attempts: await prisma.verificationCase.findMany({ where: { userId: { in: ids } }, select: { id: true, attempt: true, status: true, userId: true } }),
  }, null, 2));
}

async function cleanup(run) {
  const ids = Object.values(run.users).map(user => user.id);
  await prisma.$transaction(async tx => {
    const actual = await tx.user.findMany({ where: { id: { in: ids } }, select: { id: true, email: true, role: true } });
    for (const user of actual) assert.ok(Object.values(run.users).some(expected => expected.id === user.id && expected.email === user.email && expected.role === user.role), "Refusing to clean an unrelated account.");
    const subjects = await tx.verificationCase.findMany({ where: { userId: { in: ids } }, select: { id: true } });
    const subjectsIds = subjects.map(item => item.id);
    const cases = await tx.reviewCase.findMany({ where: { subjectType: "VerificationCase", subjectId: { in: subjectsIds } }, select: { id: true } });
    const caseIds = cases.map(item => item.id);
    await tx.auditEvent.deleteMany({ where: { OR: [{ actorId: { in: ids } }, { targetId: { in: [...subjectsIds, ...caseIds] } }] } });
    await tx.reviewCaseEvent.deleteMany({ where: { caseId: { in: caseIds } } });
    await tx.reviewCase.deleteMany({ where: { id: { in: caseIds } } });
    await tx.verificationCase.deleteMany({ where: { userId: { in: ids } } });
    if (run.orderIds) {
      assert.equal(run.orderIds.length, 2);
      run.orderIds.forEach(id => assert.match(id, /^[a-f0-9-]{36}$/));
      const orders = await tx.order.findMany({ where: { id: { in: run.orderIds } } });
      assert.ok(orders.every(order => order.clientId === run.users.client.id && order.studentId === run.users.student.id), "Refusing to clean another account's order.");
      await tx.notification.deleteMany({ where: { userId: { in: ids } } });
      await tx.orderAttachment.deleteMany({ where: { orderId: { in: run.orderIds } } });
      await tx.orderMessage.deleteMany({ where: { orderId: { in: run.orderIds } } });
      await tx.privateFile.deleteMany({ where: { ownerId: { in: ids } } });
      await tx.orderRequirement.deleteMany({ where: { orderId: { in: run.orderIds } } });
      await tx.order.deleteMany({ where: { id: { in: run.orderIds } } });
    }
    await tx.committeeAccount.deleteMany({ where: { userId: { in: ids } } });
    await tx.user.deleteMany({ where: { id: { in: ids } } });
    const existing = await tx.user.findMany({ where: { id: { in: run.baseline.map(user => user.id) } }, select: { id: true, verificationStatus: true }, orderBy: { id: "asc" } });
    assert.deepEqual(existing, run.baseline, "Existing accounts changed; cleanup rolled back.");
  });
  await fs.writeFile(path.join(directory, "cleaned.json"), JSON.stringify({ runId: run.id, preservedUsers: run.baseline.length }));
  console.log(`Removed only this run's accounts and related cases. Preserved ${run.baseline.length} existing accounts/statuses. Shared rate limits were not reset.`);
}

async function serve(run) {
  const express = require("express");
  const { createApp } = require("../src/app");
  const app = express();
  app.use(async (req, res, next) => {
    if (/^\/api\/v1\/(assistant|verification|committee\/verification|orders|notifications)(\/|$)/.test(req.path)) {
      let mode = {};
      try { mode = JSON.parse(await fs.readFile(path.join(directory, "network.json"), "utf8")); } catch { /* Normal test service. */ }
      if (mode.method && mode.method !== req.method) return next();
      if (mode.path && !req.path.endsWith(mode.path)) return next();
      if (mode.delayMs) await new Promise(resolve => setTimeout(resolve, Math.min(10000, mode.delayMs)));
      if (mode.status) return res.status(mode.status).json({ error: { code: mode.status === 409 ? "CONFLICT" : mode.status === 503 ? "FEATURE_UNAVAILABLE" : "TEST_NETWORK_FAILURE" } });
    }
    next();
  });
  const objectPath = key => {
    assert.ok(key.split("/").every(part => /^[A-Za-z0-9_-]+(?:\.[A-Za-z0-9]+)?$/.test(part)), "Unsafe test object key.");
    return path.join(directory, "objects", ...key.split("/"));
  };
  const objectStore = run.orderIds ? {
    write: async (key, body) => { const filename = objectPath(key); await fs.mkdir(path.dirname(filename), { recursive: true }); await fs.writeFile(filename, body); },
    remove: async key => fs.unlink(objectPath(key)).catch(error => { if (error.code !== "ENOENT") throw error; }),
  } : null;
  app.use(createApp({ getPrisma: () => prisma, secureCookies: false, allowedOrigins: [BASE],
    rateLimitSecret: run.rateLimitSecret, readObject: objectStore ? key => fs.readFile(objectPath(key)) : null, objectStore, googleClientId: "",
    ...(process.env.NODE_ENV === "test" && process.env.VERIFICATION_JOURNEY_AI_FIXTURE === "true" ? { aiProvider: { configured: true, generate: async () => ({text:"Fictional test response. No external AI request was made.",provider:"grok",automated:true}) } } : {}),
  }));
  const dist = path.resolve(__dirname, "../../frontend/dist");
  app.use(express.static(dist));
  app.get(/.*/, (req, res) => res.sendFile(path.join(dist, "index.html")));
  const server = app.listen(3102, "127.0.0.1", () => console.log(`Verification acceptance: ${BASE}; mock provider, isolated local test DB.`));
  const stop = () => server.close(async () => { await prisma.$disconnect(); process.exit(0); });
  process.on("SIGTERM", stop); process.on("SIGINT", stop);
}

async function main() {
  const action = process.argv[2];
  if (action === "prepare") return prepare();
  const run = await readManifest();
  if (action === "seed-orders") {
    assert.ok(!run.orderIds, "Use a fresh fixture run.");
    run.orderIds = [randomUUID(), randomUUID()];
    await fs.writeFile(manifestPath, JSON.stringify(run, null, 2));
    await prisma.$transaction(async tx => {
      for (const [index, id] of run.orderIds.entries()) await tx.order.create({ data: {
        id, source: index ? "SERVICE" : "PROJECT", clientId: run.users.client.id, studentId: run.users.student.id,
        agreedAmountPiastres: 15000, deliveryDays: 3, status: "IN_PROGRESS",
        terms: index ? { type: "service", package: { name: "Fictional package", description: "Local communication acceptance", pricePiastres: 15000, deliveryDays: 3, includedFeatures: ["Fictional handover"] }, extras: [] }
          : { type: "project", project: { title: "Fictional communication order" } },
      } });
    });
    await fs.writeFile(path.join(directory, "fictional-notes.txt"), "Fictional local order attachment. No personal information.\n");
    console.log("Prepared two isolated order fixtures for communication acceptance."); return;
  }
  if (action === "serve") { await serve(run); return true; }
  if (action === "assign") return assign(run);
  if (action === "inspect") return inspect(run);
  if (action === "cleanup") return cleanup(run);
  if (action === "approve-escalated") {
    const subjects = await prisma.verificationCase.findMany({ where: { userId: run.users.student.id }, select: { id: true } });
    const item = await prisma.reviewCase.findFirst({ where: { subjectType: "VerificationCase", subjectId: { in: subjects.map(value => value.id) }, status: "ESCALATED" } });
    assert.ok(item, "No escalated case from this run.");
    const result = await request(run, "admin", "POST", `/admin/verification/cases/${item.id}/decision`, { outcome: "APPROVED", reason: "Fictional browser acceptance review." });
    assert.equal(result.status, 200); console.log("Approved only this run's escalated student case."); return;
  }
  throw new Error("Use prepare, seed-orders, serve, assign, inspect, approve-escalated or cleanup.");
}
main().then(serving => serving || prisma.$disconnect()).catch(async error => {
  console.error(error.code || error.name, error.message.startsWith("Invalid `") ? "Fixture operation failed." : error.message);
  process.exitCode = 1; await prisma.$disconnect();
});
