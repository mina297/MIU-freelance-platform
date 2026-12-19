const { AppError } = require("../../shared/errors");
const { parseNote, parseDeliveryMessage, parseRevisionReason } = require("./deliveries.validation");

const MAX_NOTES = 20;
const NOTE_STATUSES = ["AWAITING_PAYMENT", "IN_PROGRESS", "DELIVERED", "REVISION_REQUESTED"];
const DELIVERABLE = ["IN_PROGRESS", "REVISION_REQUESTED"];

// Raised inside a transaction when a guarded write changed nothing.
class LostRace extends Error {}

const conflict = () => new AppError(409, "CONFLICT", "The order changed. Reload and try again.");
const notAllowed = (message) => new AppError(403, "FORBIDDEN", message);

// Work inside an order after it exists: client notes, deliveries, revision requests and
// acceptance (M2). Order status is only written through the orders service, in the same
// transaction as the delivery rows, so a status can never disagree with its history.
function createDeliveriesService({ prisma, orders, notifications = null, onAccepted }) {
  const serializeNote = (n) => ({ id: n.id, orderId: n.orderId, note: n.body, createdAt: n.createdAt });
  const serializeDelivery = (d, revision) => ({
    id: d.id, orderId: d.orderId, number: d.number, message: d.message, createdAt: d.createdAt,
    revisionRequest: revision ? { id: revision.id, reason: revision.reason, createdAt: revision.createdAt } : null,
  });

  // Loads the order for its client or student; anyone else gets the usual 404.
  async function load(user, orderId, side) {
    const order = await orders.getOrderForParticipant(user, orderId);
    const actorId = side === "client" ? order.clientId : order.studentId;
    if (actorId !== user.id) {
      throw notAllowed(side === "client" ? "Only the client of this order can do this." : "Only the student of this order can do this.");
    }
    return order;
  }

  const current = async (user, orderId) => orders.serializeOrder(await orders.getOrderForParticipant(user, orderId));

  return {
    async addRequirement(user, orderId, body) {
      const note = parseNote(body);
      const order = await load(user, orderId, "client");
      if (!NOTE_STATUSES.includes(order.status)) throw new AppError(409, "INVALID_STATE", `Notes cannot be added to a ${order.status.toLowerCase().replace("_", " ")} order.`);
      if ((await prisma.orderRequirement.count({ where: { orderId } })) >= MAX_NOTES) {
        throw new AppError(409, "LIMIT_REACHED", `An order can hold at most ${MAX_NOTES} notes.`);
      }
      return serializeNote(await prisma.orderRequirement.create({ data: { orderId, authorId: user.id, body: note } }));
    },

    async listRequirements(user, orderId) {
      await orders.getOrderForParticipant(user, orderId);
      const rows = await prisma.orderRequirement.findMany({ where: { orderId }, orderBy: [{ createdAt: "asc" }, { id: "asc" }] });
      return rows.map(serializeNote);
    },

    // Student submits work. Allowed from IN_PROGRESS (first delivery) or REVISION_REQUESTED.
    async submitDelivery(user, orderId, body) {
      const message = parseDeliveryMessage(body);
      const order = await load(user, orderId, "student");
      if (!DELIVERABLE.includes(order.status)) {
        throw new AppError(409, "INVALID_STATE", order.status === "AWAITING_PAYMENT"
          ? "Work can only be delivered after the order is paid."
          : `A ${order.status.toLowerCase().replace("_", " ")} order cannot receive a delivery.`);
      }
      const notify = notifications ? await notifications.prepare(prisma) : async () => null;
      try {
        const delivery = await prisma.$transaction(async (tx) => {
          // The guard and the insert commit together; a double click loses the guard.
          if ((await orders.transition(tx, { orderId, from: DELIVERABLE, to: "DELIVERED", studentId: user.id })) !== 1) throw new LostRace();
          const last = await tx.delivery.findFirst({ where: { orderId }, orderBy: { number: "desc" } });
          const created = await tx.delivery.create({ data: { orderId, number: (last ? last.number : 0) + 1, message } });
          await notify(tx, { userId: order.clientId, kind: "ORDER_UPDATED", eventKey: `delivery:${created.id}`, orderId });
          return created;
        });
        return { delivery: serializeDelivery(delivery), order: await current(user, orderId) };
      } catch (error) {
        if (error instanceof LostRace || error.code === "P2002") throw conflict();
        throw error;
      }
    },

    // Client asks for changes to the latest delivery.
    async requestRevision(user, orderId, body) {
      const reason = parseRevisionReason(body);
      const order = await load(user, orderId, "client");
      if (order.status !== "DELIVERED") throw new AppError(409, "INVALID_STATE", "Changes can only be requested after a delivery.");
      const notify = notifications ? await notifications.prepare(prisma) : async () => null;
      try {
        const revision = await prisma.$transaction(async (tx) => {
          if ((await orders.transition(tx, { orderId, from: ["DELIVERED"], to: "REVISION_REQUESTED", clientId: user.id })) !== 1) throw new LostRace();
          const latest = await tx.delivery.findFirst({ where: { orderId }, orderBy: { number: "desc" } });
          if (!latest) throw new LostRace();
          const created = await tx.revisionRequest.create({ data: { orderId, deliveryId: latest.id, reason } });
          await notify(tx, { userId: order.studentId, kind: "ORDER_UPDATED", eventKey: `revision:${created.id}`, orderId });
          return created;
        });
        return { revisionRequest: { id: revision.id, deliveryId: revision.deliveryId, reason: revision.reason, createdAt: revision.createdAt }, order: await current(user, orderId) };
      } catch (error) {
        if (error instanceof LostRace || error.code === "P2002") throw conflict();
        throw error;
      }
    },

    // Client accepts the latest delivery. Repeating it on a completed order changes nothing.
    // Completion moves no money itself: it tells payments (onAccepted) that the delivery was
    // accepted, which makes the final instalment payable. Repeating it re-sends that signal,
    // which payments ignores once handled, so an interrupted accept can be finished.
    async complete(user, orderId) {
      const order = await load(user, orderId, "client");
      if (order.status === "COMPLETED") {
        await onAccepted?.(orderId, user.id);
        return { order: orders.serializeOrder(order), changed: false };
      }
      if (order.status !== "DELIVERED") throw new AppError(409, "INVALID_STATE", "Only a delivered order can be accepted.");
      const notify = notifications ? await notifications.prepare(prisma) : async () => null;
      const complete = async db => {
        const changed = await orders.transition(db, { orderId, from: ["DELIVERED"], to: "COMPLETED", clientId: user.id });
        if (changed === 1) await notify(db, { userId: order.studentId, kind: "ORDER_UPDATED", eventKey: `order:${orderId}:completed`, orderId });
        return changed;
      };
      if ((notifications ? await prisma.$transaction(complete) : await complete(prisma)) !== 1) {
        const latest = await orders.getOrderForParticipant(user, orderId);
        if (latest.status === "COMPLETED") {
          await onAccepted?.(orderId, user.id);
          return { order: orders.serializeOrder(latest), changed: false };
        }
        throw conflict();
      }
      await onAccepted?.(orderId, user.id);
      return { order: await current(user, orderId), changed: true };
    },

    async listDeliveries(user, orderId) {
      await orders.getOrderForParticipant(user, orderId);
      const [deliveries, revisions] = await Promise.all([
        prisma.delivery.findMany({ where: { orderId }, orderBy: { number: "asc" } }),
        prisma.revisionRequest.findMany({ where: { orderId } }),
      ]);
      const byDelivery = new Map(revisions.map((r) => [r.deliveryId, r]));
      return deliveries.map((d) => serializeDelivery(d, byDelivery.get(d.id)));
    },
  };
}

module.exports = { createDeliveriesService, MAX_NOTES };
