const assert = require("node:assert/strict");
const { test, before, after } = require("node:test");
const { randomUUID } = require("node:crypto");
const { once } = require("node:events");
const { assertTestDatabase } = require("../../scripts/test-database-env");
assert.equal(process.env.NODE_ENV, "test"); assertTestDatabase(process.env.DATABASE_URL);
let prisma = require("../../src/config/prisma");
const { PrismaClient } = require("../../src/generated/prisma");
const { PrismaPg } = require("@prisma/adapter-pg");
const { createDatabaseTestApp, clearDatabaseTestRateLimits } = require("../helpers/testApp");
const { hashPassword } = require("../../src/features/auth/passwords");
const { createMessagesService } = require("../../src/modules/communication/messages");
const actors = {}, cookies = {}, orderIds = [randomUUID(), randomUUID()];
const objects = new Map();
const aiRequests = [];
let server, base, upload, firstMessage;
const textBytes = Buffer.from("Fictional order attachment. No personal information.", "utf8");
const store = { write: async (key, body) => objects.set(key, Buffer.from(body)), remove: async key => objects.delete(key) };
async function start() {
  const app = createDatabaseTestApp(prisma, { getPrisma: () => prisma, secureCookies: false, allowedOrigins: ["http://communication.test"], objectStore: store,
    readObject: async key => objects.get(key), googleClientId: "", aiProvider: { configured: true, generate: async (instructions,input) => {
      aiRequests.push({instructions,input});return {text:"Fictional translated text",provider:"groq",automated:true};
    } } });
  server = app.listen(0, "127.0.0.1"); await once(server, "listening"); base = `http://127.0.0.1:${server.address().port}/api/v1`;
}
async function call(actor, method, route, body, extra = {}) {
  const res = await fetch(base + route, { method, headers: { Origin: "http://communication.test", ...(actor ? { cookie: cookies[actor] } : {}),
    ...(Buffer.isBuffer(body) ? { "Content-Type": "text/plain", "X-File-Name": "fictional-notes.txt" } : { "Content-Type": "application/json" }), ...extra },
    ...(body === undefined ? {} : { body: Buffer.isBuffer(body) ? body : JSON.stringify(body) }) });
  const bytes = Buffer.from(await res.arrayBuffer());
  return { status: res.status, headers: res.headers, bytes, json: () => JSON.parse(bytes.toString()) };
}
before(async () => {
  const passwordHash = await hashPassword("FictionalCommunication2026!");
  for (const [key, role] of Object.entries({ client: "CLIENT", student: "STUDENT", outsider: "CLIENT", reviewer: "COMMITTEE", admin: "ADMIN" })) {
    actors[key] = await prisma.user.create({ data: { id: randomUUID(), firstName: "Fictional", lastName: key, role, passwordHash, email: `communication-${randomUUID()}@example.test` } });
  }
  await prisma.committeeAccount.create({ data: { userId: actors.reviewer.id, committee: "VERIFICATION", createdById: actors.admin.id } });
  for (const [index, id] of orderIds.entries()) await prisma.order.create({ data: { id, source: index ? "SERVICE" : "PROJECT", clientId: actors.client.id, studentId: actors.student.id,
    agreedAmountPiastres: 15000, deliveryDays: 3, status: "IN_PROGRESS", terms: index ? { type: "service", package: { name: "Fictional package", description: "Test", pricePiastres: 15000, includedFeatures: ["Test"], deliveryDays: 3 }, extras: [] } : { type: "project", project: { title: "Fictional communication order" } } } });
  await start();
  for (const [key, user] of Object.entries(actors)) {
    const res = await fetch(base + "/auth/login", { method: "POST", headers: { Origin: "http://communication.test", "Content-Type": "application/json" },
      body: JSON.stringify({ email: user.email, password: "FictionalCommunication2026!" }) });
    assert.equal(res.status, 200); cookies[key] = res.headers.getSetCookie().map(item => item.split(";")[0]).join("; ");
  }
});
after(async () => {
  if (server) await new Promise(resolve => server.close(resolve));
  const ids = Object.values(actors).map(user => user.id);
  const vcs = await prisma.verificationCase.findMany({ where: { userId: { in: ids } }, select: { id: true } });
  const reviews = await prisma.reviewCase.findMany({ where: { subjectType: "VerificationCase", subjectId: { in: vcs.map(value => value.id) } }, select: { id: true } });
  await prisma.auditEvent.deleteMany({ where: { OR: [{ actorId: { in: ids } }, { targetId: { in: [...vcs, ...reviews].map(value => value.id) } }] } });
  await prisma.reviewCaseEvent.deleteMany({ where: { caseId: { in: reviews.map(value => value.id) } } });
  await prisma.reviewCase.deleteMany({ where: { id: { in: reviews.map(value => value.id) } } });
  await prisma.verificationCase.deleteMany({ where: { userId: { in: ids } } });
  await prisma.notification.deleteMany({ where: { userId: { in: ids } } });
  await prisma.orderAttachment.deleteMany({ where: { orderId: { in: orderIds } } });
  await prisma.orderMessage.deleteMany({ where: { orderId: { in: orderIds } } });
  await prisma.privateFile.deleteMany({ where: { ownerId: { in: ids } } });
  const deliveries = await prisma.delivery.findMany({ where: { orderId: { in: orderIds } }, select: { id: true } });
  await prisma.revisionRequest.deleteMany({ where: { orderId: { in: orderIds } } });
  await prisma.delivery.deleteMany({ where: { id: { in: deliveries.map(value => value.id) } } });
  await prisma.order.deleteMany({ where: { id: { in: orderIds } } });
  await prisma.committeeAccount.deleteMany({ where: { userId: { in: ids } } });
  await prisma.user.deleteMany({ where: { id: { in: ids } } });
  await clearDatabaseTestRateLimits(prisma); await prisma.$disconnect();
});

test("messages and real attachment bytes are private; concurrent retries create one message and alert", async () => {
  const id = orderIds[0], uploadKey = randomUUID();
  assert.equal((await call(null, "GET", `/orders/${id}/messages`)).status, 401);
  assert.equal((await call("outsider", "GET", `/orders/${id}/messages`)).status, 404);
  assert.equal((await call("admin", "GET", `/orders/${id}/messages`)).status, 403);
  const attachments = await Promise.all(Array.from({ length: 4 }, () => call("client", "POST", `/orders/${id}/attachments`, textBytes, { "Idempotency-Key": uploadKey })));
  assert.equal(attachments.filter(res => res.status === 201).length, 1);
  assert.ok(attachments.every(res => [200, 201].includes(res.status)));
  upload = attachments[0].json().data;
  assert.equal((await call("student", "GET", `/orders/${id}/attachments/${upload.id}/download`)).status, 404, "staged upload is owner-only");
  const body = { text: "Fictional message <script>not HTML</script>", attachmentIds: [upload.id] }, key = randomUUID();
  const sent = await Promise.all(Array.from({ length: 8 }, () => call("client", "POST", `/orders/${id}/messages`, body, { "Idempotency-Key": key })));
  assert.equal(sent.filter(res => res.status === 201).length, 1);
  assert.ok(sent.every(res => [200, 201].includes(res.status)), sent.map(res => res.status).join(","));
  firstMessage = sent[0].json().data;
  assert.equal(firstMessage.text, body.text);
  assert.equal(await prisma.notification.count({ where: { userId: actors.student.id, eventKey: `message:${firstMessage.id}` } }), 1);
  assert.equal((await call("client", "POST", `/orders/${id}/messages`, { ...body, text: "Changed" }, { "Idempotency-Key": key })).status, 409);
  const received = await call("student", "GET", `/orders/${id}/messages`);
  assert.equal(received.json().unreadCount, 1); assert.ok(!JSON.stringify(received.json()).includes("objectKey"));
  const file = await call("student", "GET", `/orders/${id}/attachments/${upload.id}/download`);
  assert.equal(file.status, 200); assert.deepEqual(file.bytes, textBytes); assert.equal(file.headers.get("cache-control"), "no-store");
  assert.match(file.headers.get("content-disposition"), /^attachment/);
  assert.equal((await call("outsider", "GET", `/orders/${id}/attachments/${upload.id}/download`)).status, 404);
  assert.equal((await call("student", "GET", `/orders/${orderIds[1]}/attachments/${upload.id}/download`)).status, 404);
  assert.equal((await call("client", "DELETE", `/orders/${id}/attachments/${upload.id}`)).status, 404, "sent attachments cannot be removed");
});

test("read cursors never acknowledge later messages, and notification reads are owner-only", async () => {
  const id = orderIds[0];
  const second = await call("client", "POST", `/orders/${id}/messages`, { text: "Later fictional message" }, { "Idempotency-Key": randomUUID() }); assert.equal(second.status, 201);
  assert.equal((await call("student", "POST", `/orders/${id}/messages/read`, { throughMessageId: firstMessage.id })).status, 200);
  const list = (await call("student", "GET", `/orders/${id}/messages`)).json(); assert.equal(list.unreadCount, 1);
  const notifications = (await call("student", "GET", "/notifications")).json(); assert.equal(notifications.unreadCount, 1);
  assert.equal((await call("outsider", "POST", `/notifications/${notifications.data[0].id}/read`)).status, 404);
  assert.equal((await call("student", "POST", `/notifications/${notifications.data[0].id}/read`)).status, 200);
  assert.equal((await call("student", "GET", "/notifications/unread-count")).json().unreadCount, 0);
  assert.equal((await call("student", "POST", `/orders/${id}/messages/read`, { throughMessageId: randomUUID() })).status, 404);
});

test("preferences persist per account and suppress only the selected in-app events", async () => {
  const patch = { "New messages": false };
  assert.equal((await call("student", "PATCH", "/notifications/preferences", patch)).status, 200);
  const before = await prisma.notification.count({ where: { userId: actors.student.id } });
  assert.equal((await call("client", "POST", `/orders/${orderIds[1]}/messages`, { text: "Suppressed alert, retained message" }, { "Idempotency-Key": randomUUID() })).status, 201);
  assert.equal(await prisma.notification.count({ where: { userId: actors.student.id } }), before);
  assert.equal((await call("student", "GET", "/notifications/preferences")).json().data["New messages"], false);
  assert.equal((await call("client", "GET", "/notifications/preferences")).json().data["New messages"], true);
  assert.equal((await call("student", "PATCH", "/notifications/preferences", { userId: actors.client.id })).status, 422);
  assert.equal((await call("student", "PATCH", "/notifications/preferences", { "New messages": true })).status, 200);
});

test("invalid/cross-order files are rejected and an audit failure rolls back both message and notification", async () => {
  assert.equal((await call("client", "POST", `/orders/${orderIds[0]}/attachments`, Buffer.from("not a png"), { "Content-Type": "image/png", "Idempotency-Key": randomUUID() })).status, 415);
  assert.equal((await call("client", "POST", `/orders/${orderIds[1]}/messages`, { text: "Wrong file", attachmentIds: [upload.id] }, { "Idempotency-Key": randomUUID() })).status, 422);
  const count = await prisma.orderMessage.count({ where: { orderId: orderIds[0] } });
  const alerts = await prisma.notification.count({ where: { userId: actors.student.id } });
  const broken = createMessagesService({ prisma, objectStore: store, audit: { record: async () => { throw new Error("EXPECTED_AUDIT_FAILURE"); } } });
  await assert.rejects(broken.send(actors.client, orderIds[0], { text: "Should roll back" }, randomUUID()), /EXPECTED_AUDIT_FAILURE/);
  assert.equal(await prisma.orderMessage.count({ where: { orderId: orderIds[0] } }), count);
  assert.equal(await prisma.notification.count({ where: { userId: actors.student.id } }), alerts);
});

test("verification decisions and delivery/revision/completion emit one transactional alert", async () => {
  const submitted = await call("student", "POST", "/verification/cases", { documentType: "MIU_STUDENT_ID", consentAccepted: true, capture: { faceAndDocumentInFrame: true } }); assert.equal(submitted.status, 201);
  const vc = await prisma.verificationCase.findFirst({ where: { userId: actors.student.id } });
  const review = await prisma.reviewCase.findFirst({ where: { subjectType: "VerificationCase", subjectId: vc.id } });
  assert.equal((await call("admin", "POST", `/admin/cases/${review.id}/assign`, { assigneeId: actors.reviewer.id })).status, 200);
  const decision = { outcome: "RESUBMISSION_REQUESTED", reason: "Fictional test resubmission" };
  assert.equal((await call("reviewer", "POST", `/committee/verification/cases/${review.id}/decision`, decision)).status, 200);
  assert.equal((await call("reviewer", "POST", `/committee/verification/cases/${review.id}/decision`, decision)).status, 200);
  assert.equal(await prisma.notification.count({ where: { userId: actors.student.id, kind: "VERIFICATION_UPDATED" } }), 1);
  const id = orderIds[0];
  assert.equal((await call("student", "POST", `/orders/${id}/deliveries`, { message: "Fictional delivery" })).status, 201);
  assert.equal((await call("client", "POST", `/orders/${id}/revision-requests`, { reason: "Fictional revision" })).status, 201);
  assert.equal((await call("student", "POST", `/orders/${id}/deliveries`, { message: "Fictional revised delivery" })).status, 201);
  assert.equal((await call("client", "POST", `/orders/${id}/complete`)).status, 200);
  assert.equal((await call("client", "POST", `/orders/${id}/complete`)).status, 200);
  assert.equal(await prisma.notification.count({ where: { orderId: id, eventKey: `order:${id}:completed` } }), 1);
  assert.equal((await call("client", "POST", `/orders/${id}/messages`, { text: "Closed" }, { "Idempotency-Key": randomUUID() })).status, 409);
});

test("unused uploads recover only for their owner and can be retired without leaking downloads", async () => {
  const id = orderIds[1];
  const result = await call("client", "POST", `/orders/${id}/attachments`, textBytes, { "Idempotency-Key": randomUUID() });
  assert.equal(result.status, 201); const staged = result.json().data;
  assert.ok((await call("client", "GET", `/orders/${id}/attachments`)).json().data.some(item => item.id === staged.id));
  assert.ok(!(await call("student", "GET", `/orders/${id}/attachments`)).json().data.some(item => item.id === staged.id));
  assert.equal((await call("student", "DELETE", `/orders/${id}/attachments/${staged.id}`)).status, 404);
  assert.equal((await call("client", "DELETE", `/orders/${id}/attachments/${staged.id}`)).status, 200);
  assert.equal((await call("client", "DELETE", `/orders/${id}/attachments/${staged.id}`)).status, 200);
  assert.equal((await call("client", "GET", `/orders/${id}/attachments/${staged.id}/download`)).status, 404);
  assert.equal((await call("client", "POST", `/orders/${id}/attachments`, textBytes, { "X-File-Name": "..%2Fsecret.txt", "Idempotency-Key": randomUUID() })).status, 422);
});

test("communication tables enforce row security with no direct browser policies", async () => {
  const rows = await prisma.$queryRaw`SELECT c.relname, c.relrowsecurity,
    (SELECT count(*)::integer FROM pg_policy p WHERE p.polrelid = c.oid) AS policies
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relname IN ('OrderMessage', 'OrderAttachment', 'OrderMessageRead', 'Notification')`;
  assert.equal(rows.length, 4);
  for (const row of rows) { assert.equal(row.relrowsecurity, true); assert.equal(row.policies, 0); }
});

test("message translation uses server text, needs consent and refuses outsiders without calling AI", async () => {
  const route=`/orders/${orderIds[0]}/messages/${firstMessage.id}/translation`;
  const body={targetLanguage:"ar",consentAccepted:true};
  assert.equal((await call(null,"POST",route,body)).status,401);
  assert.equal((await call("outsider","POST",route,body)).status,404);
  assert.equal(aiRequests.length,0);
  assert.equal((await call("student","POST",route,{...body,consentAccepted:false})).status,422);
  assert.equal((await call("student","POST",route,{...body,text:"spoofed"})).status,422);
  const translated=await call("student","POST",route,body);assert.equal(translated.status,200);
  assert.equal(translated.json().data.provider,"groq");
  assert.equal(aiRequests.at(-1).input[0].content,firstMessage.text);
  assert.equal((await prisma.orderMessage.findUnique({where:{id:firstMessage.id}})).body,firstMessage.text);
});

test("email queue is transactional, respects channel preferences and retries a frozen payload; reminders deduplicate", async () => {
  const {emitNotification}=require("../../src/modules/communication/notifications");
  const {createDeliveryWorker}=require("../../src/modules/communication/deliveryWorker");
  const previous=process.env.NOTIFICATION_EMAIL_ENABLED;process.env.NOTIFICATION_EMAIL_ENABLED="true";
  const previousKey=process.env.RESEND_API_KEY,previousFrom=process.env.MAIL_FROM;
  process.env.RESEND_API_KEY="fictional-test-key";process.env.MAIL_FROM="test@example.test";
  try {
    await call("student","PATCH","/notifications/preferences",{"In-app notifications":false,"Email notifications":true});
    const event={userId:actors.student.id,kind:"MESSAGE_RECEIVED",eventKey:`test-email:${randomUUID()}`,orderId:orderIds[1]};
    await assert.rejects(prisma.$transaction(async tx=>{await emitNotification(tx,event);throw new Error("EXPECTED_ROLLBACK");}),/EXPECTED_ROLLBACK/);
    assert.equal(await prisma.notificationEmail.count({where:{userId:event.userId,eventKey:event.eventKey}}),0);
    await prisma.$transaction(async tx=>{await emitNotification(tx,event);await emitNotification(tx,event);});
    assert.equal(await prisma.notification.count({where:{userId:event.userId,eventKey:event.eventKey}}),0,"email does not require enabling in-app alerts");
    assert.equal(await prisma.notificationEmail.count({where:{userId:event.userId,eventKey:event.eventKey}}),1);
    let clock=new Date(),requests=[];
    const mailer={payload:(job,email)=>({to:[email],text:"Fictional update"}),send:async job=>{requests.push({id:job.id,payload:structuredClone(job.payload)});if(requests.length===1)throw new Error("EXPECTED_RETRY");return "fictional-provider-id";}};
    const worker=createDeliveryWorker({prisma,userId:actors.student.id,mailer,now:()=>clock,emailEnabled:()=>true,remindersEnabled:()=>true});
    await worker.dispatch();
    let job=await prisma.notificationEmail.findUnique({where:{userId_eventKey:{userId:event.userId,eventKey:event.eventKey}}});
    assert.equal(job.status,"PENDING");assert.ok(job.payload);
    clock=new Date(clock.getTime()+61000);await worker.dispatch();
    job=await prisma.notificationEmail.findUnique({where:{id:job.id}});assert.equal(job.status,"SENT");
    assert.equal(requests[0].id,requests[1].id);assert.deepEqual(requests[0].payload,requests[1].payload);
    await prisma.orderMessage.updateMany({where:{orderId:orderIds[1]},data:{createdAt:new Date(clock.getTime()-25*3600000)}});
    await worker.reminders();await worker.reminders();
    assert.equal(await prisma.notificationEmail.count({where:{userId:actors.student.id,kind:"MESSAGE_REMINDER"}}),1);
    await call("student","PATCH","/notifications/preferences",{"Email notifications":false});
    await worker.dispatch();
    assert.equal((await prisma.notificationEmail.findFirst({where:{userId:actors.student.id,kind:"MESSAGE_REMINDER"}})).status,"CANCELLED");
    await call("student","PATCH","/notifications/preferences",{"In-app notifications":true,"Email notifications":true});
  } finally {
    for(const [key,value] of [["NOTIFICATION_EMAIL_ENABLED",previous],["RESEND_API_KEY",previousKey],["MAIL_FROM",previousFrom]]){if(value===undefined)delete process.env[key];else process.env[key]=value;}
  }
});

test("messages and private file metadata survive a new backend/client; suspended users lose access", async () => {
  await new Promise(resolve => server.close(resolve)); server = null;
  await prisma.$disconnect(); prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
  await start();
  assert.equal((await call("student", "GET", `/orders/${orderIds[0]}/messages`)).json().data[0].id, firstMessage.id);
  assert.deepEqual((await call("student", "GET", `/orders/${orderIds[0]}/attachments/${upload.id}/download`)).bytes, textBytes);
  await prisma.user.update({ where: { id: actors.student.id }, data: { accountStatus: "SUSPENDED" } });
  assert.equal((await call("student", "GET", `/orders/${orderIds[0]}/messages`)).status, 401);
  assert.equal((await call("student", "GET", `/orders/${orderIds[0]}/attachments/${upload.id}/download`)).status, 401);
});
