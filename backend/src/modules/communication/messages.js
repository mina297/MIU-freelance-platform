const { randomUUID, createHash } = require("node:crypto");
const { AppError } = require("../../shared/errors");
const { UUID } = require("../../shared/authorization");
const { emitNotification } = require("./notifications");
const { messageInput, attachmentInput, requestKey } = require("./validation");
const { createAuditWriter } = require("../audit/audit.service");
const { createPrivateFileAccess } = require("../../shared/privateFiles");
const missing = () => new AppError(404, "NOT_FOUND", "Order or attachment not found.");
const conflict = message => new AppError(409, "CONFLICT", message);
const digest = value => createHash("sha256").update(value).digest("hex");
const senderSelect = { id: true, firstName: true, lastName: true, role: true };
const attachmentSelect = { id: true, file: { select: { filename: true, mediaType: true, size: true, deletedAt: true } } };
const messageSelect = { id: true, sequence: true, body: true, createdAt: true, sender: { select: senderSelect }, attachments: { select: attachmentSelect } };
function presentAttachment(item, orderId) {
  return { id: item.id, filename: item.file.filename, mediaType: item.file.mediaType, size: item.file.size,
    downloadUrl: `/api/v1/orders/${orderId}/attachments/${item.id}/download` };
}
function presentMessage(item, orderId) {
  return { id: item.id, sequence: item.sequence, text: item.body, createdAt: item.createdAt,
    sender: { id: item.sender.id, displayName: `${item.sender.firstName} ${item.sender.lastName}`, role: item.sender.role },
    attachments: item.attachments.filter(value => !value.file.deletedAt).map(value => presentAttachment(value, orderId)) };
}
function createMessagesService({ prisma, objectStore, readObject, audit = createAuditWriter(), notify = emitNotification }) {
  const removeObject = key => { if (key && objectStore) void objectStore.remove(key).catch(() => {}); };
  async function orderFor(db, user, id, { lock = false, writable = false } = {}) {
    if (!UUID.test(id) || !user || !UUID.test(user.id) || user.accountStatus !== "ACTIVE" || !["CLIENT", "STUDENT"].includes(user.role)) throw missing();
    const where = { id, [user.role === "CLIENT" ? "clientId" : "studentId"]: user.id };
    if (lock) {
      const locked = user.role === "CLIENT"
        ? await db.$queryRaw`SELECT "id" FROM "Order" WHERE "id" = ${id}::uuid AND "clientId" = ${user.id}::uuid FOR UPDATE`
        : await db.$queryRaw`SELECT "id" FROM "Order" WHERE "id" = ${id}::uuid AND "studentId" = ${user.id}::uuid FOR UPDATE`;
      if (!locked.length) throw missing();
    }
    const order = await db.order.findFirst({ where, select: { id: true, clientId: true, studentId: true, status: true } });
    if (!order) throw missing();
    const actor = await db.user.findUnique({ where: { id: user.id }, select: { role: true, accountStatus: true } });
    if (!actor || actor.role !== user.role || actor.accountStatus !== "ACTIVE") throw missing();
    if (writable && ["COMPLETED", "CANCELLED"].includes(order.status)) throw conflict("Messages are read-only for completed or cancelled orders.");
    return order;
  }
  const assertSame = (item, fingerprint) => {
    if (item.fingerprint !== fingerprint) throw conflict("This retry key was already used for different content.");
  };
  return {
    async list(user, orderId, query = {}) {
      await orderFor(prisma, user, orderId);
      const after = query.after === undefined ? 0 : Number(query.after);
      if (Object.keys(query).some(key => key !== "after") || !Number.isSafeInteger(after) || after < 0) throw new AppError(400, "VALIDATION_ERROR", "Choose a valid message cursor.");
      const rows = await prisma.orderMessage.findMany({ where: { orderId, sequence: { gt: after } }, orderBy: { sequence: "asc" }, take: 51, select: messageSelect });
      const read = await prisma.orderMessageRead.findUnique({ where: { orderId_userId: { orderId, userId: user.id } } });
      const items = rows.slice(0, 50);
      return { data: items.map(item => presentMessage(item, orderId)), nextAfter: rows.length > 50 ? items.at(-1).sequence : null,
        unreadCount: await prisma.orderMessage.count({ where: { orderId, senderId: { not: user.id }, sequence: { gt: read?.lastReadSequence ?? 0 } } }) };
    },
    async send(user, orderId, input, key) {
      const value = messageInput(input); key = requestKey(key);
      const fingerprint = digest(JSON.stringify({ text: value.text, ids: [...value.attachmentIds].sort() }));
      return prisma.$transaction(async tx => {
        const order = await orderFor(tx, user, orderId, { lock: true });
        const where = { orderId_senderId_requestKey: { orderId, senderId: user.id, requestKey: key } };
        const prior = await tx.orderMessage.findUnique({ where, select: { ...messageSelect, fingerprint: true } });
        if (prior) { assertSame(prior, fingerprint); return { data: presentMessage(prior, orderId), created: false }; }
        if (["COMPLETED", "CANCELLED"].includes(order.status)) throw conflict("Messages are read-only for completed or cancelled orders.");
        const attachments = await tx.orderAttachment.findMany({ where: { id: { in: value.attachmentIds }, orderId, ownerId: user.id, messageId: null, file: { deletedAt: null } }, select: { id: true } });
        if (attachments.length !== value.attachmentIds.length) throw new AppError(422, "VALIDATION_ERROR", "Use only your unattached uploads from this order.");
        const last = await tx.orderMessage.aggregate({ where: { orderId }, _max: { sequence: true } });
        const message = await tx.orderMessage.create({ data: { orderId, senderId: user.id, sequence: (last._max.sequence ?? 0) + 1, body: value.text, requestKey: key, fingerprint }, select: { id: true } });
        if (value.attachmentIds.length) await tx.orderAttachment.updateMany({ where: { id: { in: value.attachmentIds }, orderId, ownerId: user.id, messageId: null }, data: { messageId: message.id } });
        await notify(tx, { userId: user.id === order.clientId ? order.studentId : order.clientId, kind: "MESSAGE_RECEIVED", eventKey: `message:${message.id}`, orderId });
        await audit.record(tx, { actorId: user.id, targetType: "OrderMessage", targetId: message.id, action: "message.sent" });
        return { data: presentMessage(await tx.orderMessage.findUnique({ where: { id: message.id }, select: messageSelect }), orderId), created: true };
      });
    },
    async markRead(user, orderId, input) {
      if (!input || Object.keys(input).length !== 1 || !UUID.test(input.throughMessageId)) throw new AppError(422, "VALIDATION_ERROR", "Choose the last displayed message.");
      return prisma.$transaction(async tx => {
        await orderFor(tx, user, orderId, { lock: true });
        const message = await tx.orderMessage.findFirst({ where: { id: input.throughMessageId, orderId }, select: { sequence: true } });
        if (!message) throw missing();
        const where = { orderId_userId: { orderId, userId: user.id } };
        const current = await tx.orderMessageRead.findUnique({ where });
        await tx.orderMessageRead.upsert({ where, create: { orderId, userId: user.id, lastReadSequence: message.sequence },
          update: { lastReadSequence: Math.max(message.sequence, current?.lastReadSequence ?? 0) } });
        // Acknowledges only messages actually displayed, never later arrivals.
        const seen = await tx.orderMessage.findMany({ where: { orderId, sequence: { gt: current?.lastReadSequence ?? 0, lte: message.sequence }, senderId: { not: user.id } }, select: { id: true } });
        await tx.notification.updateMany({ where: { userId: user.id, orderId, kind: "MESSAGE_RECEIVED", readAt: null, eventKey: { in: seen.map(item => `message:${item.id}`) } }, data: { readAt: new Date() } });
        return { ok: true, unreadCount: await tx.orderMessage.count({ where: { orderId, senderId: { not: user.id }, sequence: { gt: Math.max(message.sequence, current?.lastReadSequence ?? 0) } } }) };
      });
    },
    async uploads(user, orderId) {
      await orderFor(prisma, user, orderId);
      const rows = await prisma.orderAttachment.findMany({ where: { orderId, ownerId: user.id, messageId: null, file: { deletedAt: null } }, orderBy: { createdAt: "asc" }, take: 10, select: attachmentSelect });
      return { data: rows.map(item => presentAttachment(item, orderId)) };
    },
    async upload(user, orderId, input, key) {
      const initialOrder = await orderFor(prisma, user, orderId);
      const file = attachmentInput(input); key = requestKey(key);
      const fingerprint = digest(Buffer.concat([Buffer.from(JSON.stringify([file.filename, file.mediaType])), file.body]));
      const lookup = { orderId_ownerId_requestKey: { orderId, ownerId: user.id, requestKey: key } };
      const prior = await prisma.orderAttachment.findUnique({ where: lookup, include: { file: true } });
      if (prior) { assertSame(prior, fingerprint); if (prior.file.deletedAt) throw missing(); return { data: presentAttachment(prior, orderId), created: false }; }
      if (["COMPLETED", "CANCELLED"].includes(initialOrder.status)) throw conflict("Messages are read-only for completed or cancelled orders.");
      if (!objectStore) throw new AppError(503, "STORAGE_UNAVAILABLE", "Private file storage is not available.");
      const objectKey = `order-attachments/${orderId}/${randomUUID()}.bin`;
      try { await objectStore.write(objectKey, file.body, file.mediaType); }
      catch { throw new AppError(503, "STORAGE_UNAVAILABLE", "Could not upload the file. Please retry."); }
      try {
        const result = await prisma.$transaction(async tx => {
          const order = await orderFor(tx, user, orderId, { lock: true });
          const previous = await tx.orderAttachment.findUnique({ where: lookup, include: { file: true } });
          if (previous) { assertSame(previous, fingerprint); if (previous.file.deletedAt) throw missing(); return { data: presentAttachment(previous, orderId), created: false }; }
          if (["COMPLETED", "CANCELLED"].includes(order.status)) throw conflict("Messages are read-only for completed or cancelled orders.");
          if (await tx.orderAttachment.count({ where: { orderId, ownerId: user.id, messageId: null, file: { deletedAt: null } } }) >= 10) throw conflict("Remove an unused upload before uploading another file.");
          const stored = await tx.privateFile.create({ data: { ownerId: user.id, objectKey, purpose: "ORDER_ATTACHMENT", filename: file.filename, mediaType: file.mediaType, size: file.body.length } });
          const attachment = await tx.orderAttachment.create({ data: { orderId, ownerId: user.id, fileId: stored.id, requestKey: key, fingerprint }, include: { file: true } });
          await audit.record(tx, { actorId: user.id, targetType: "PrivateFile", targetId: stored.id, action: "message.attachment_uploaded" });
          return { data: presentAttachment(attachment, orderId), created: true };
        });
        if (!result.created) removeObject(objectKey);
        return result;
      } catch (error) { removeObject(objectKey); throw error; }
    },
    async removeUpload(user, orderId, id) {
      if (!UUID.test(id)) throw missing();
      const objectKey = await prisma.$transaction(async tx => {
        await orderFor(tx, user, orderId, { lock: true });
        const item = await tx.orderAttachment.findFirst({ where: { id, orderId, ownerId: user.id, messageId: null }, include: { file: true } });
        if (!item) throw missing();
        if (item.file.deletedAt) return null;
        await tx.privateFile.update({ where: { id: item.fileId }, data: { deletedAt: new Date() } });
        await audit.record(tx, { actorId: user.id, targetType: "PrivateFile", targetId: item.fileId, action: "message.attachment_removed" });
        return item.file.objectKey;
      });
      removeObject(objectKey); return { ok: true };
    },
    async download(user, orderId, id) {
      await orderFor(prisma, user, orderId);
      if (!UUID.test(id)) throw missing();
      const item = await prisma.orderAttachment.findFirst({ where: { id, orderId, OR: [{ messageId: { not: null } }, { ownerId: user.id }] }, select: { fileId: true } });
      if (!item) throw missing();
      if (!readObject) throw new AppError(503, "STORAGE_UNAVAILABLE", "Private file storage is not available.");
      const read = createPrivateFileAccess({ getPrisma: () => prisma, readObject, canRead: async () => true });
      const file = await read(user, item.fileId);
      if (!file) throw missing();
      return file;
    },
  };
}
module.exports = { createMessagesService };
