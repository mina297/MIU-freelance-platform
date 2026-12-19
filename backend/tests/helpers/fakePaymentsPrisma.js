const { randomUUID } = require("node:crypto");

// In-memory stand-in for the Prisma calls the payments and escrow modules use.
// $transaction snapshots every table and restores it when the callback throws, so
// atomicity is exercised. Real SQL behaviour (unique indexes, row locks, isolation) is
// not verified without a database.
function fakePrisma() {
  const t = { order: new Map(), payment: new Map(), tx: new Map(), escrow: new Map(), events: new Map(), escrowEvents: new Map(), deliveries: new Map() };
  const copy = (m) => new Map([...m].map(([k, v]) => [k, { ...v }]));
  const fake = { t, failOn: null };
  const maybeFail = (name) => { if (fake.failOn === name) throw new Error(`${name} failed`); };
  const clone = (row) => (row ? { ...row } : null);
  const matches = (row, where = {}) =>
    Object.entries(where).every(([k, v]) => (v && typeof v === "object" && v.in ? v.in.includes(row[k]) : row[k] === v));
  const apply = (row, data) => {
    for (const [k, v] of Object.entries(data)) {
      row[k] = v && typeof v === "object" && !(v instanceof Date) && "increment" in v ? (row[k] ?? 0) + v.increment : v;
    }
  };
  const list = (map, where) => [...map.values()].filter((r) => matches(r, where));

  fake.order = {
    findUnique: async ({ where }) => clone(t.order.get(where.id)),
    updateMany: async ({ where, data }) => {
      const hits = list(t.order, where);
      hits.forEach((o) => apply(o, data));
      return { count: hits.length };
    },
  };
  // Enough of Prisma's where language for the order list: AND / OR, { not }, and the
  // one-to-one escrow relation with is / isNot.
  const escrowOf = (order) => [...t.escrow.values()].find((e) => e.orderId === order.id) ?? null;
  const orderMatches = (order, where = {}) =>
    Object.entries(where).every(([k, v]) => {
      if (k === "AND") return v.every((w) => orderMatches(order, w));
      if (k === "OR") return v.some((w) => orderMatches(order, w));
      if (k === "escrow") {
        const e = escrowOf(order);
        if ("isNot" in v) return v.isNot === null ? e !== null : e === null;
        if ("is" in v) return v.is === null ? e === null : e !== null && matches(e, v.is);
        return false;
      }
      if (v && typeof v === "object" && "not" in v) return order[k] !== v.not;
      return matches(order, { [k]: v });
    });
  const listOrders = (where) => [...t.order.values()].filter((o) => orderMatches(o, where));
  fake.order.count = async ({ where }) => listOrders(where).length;
  fake.order.findMany = async ({ where, skip = 0, take = 1000 }) =>
    listOrders(where)
      .sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0))
      .slice(skip, skip + take)
      .map((o) => ({ ...o, escrow: clone(escrowOf(o)), service: o.service ?? null, project: o.project ?? null, client: o.client ?? null, student: o.student ?? null }));
  fake.delivery = { count: async ({ where }) => list(t.deliveries, where).length };
  fake.payment = {
    findUnique: async ({ where }) => {
      if (where.id) return clone(t.payment.get(where.id));
      if (where.providerRef) return clone([...t.payment.values()].find((p) => p.providerRef === where.providerRef));
      const { clientId, idempotencyKey } = where.clientId_idempotencyKey;
      return clone([...t.payment.values()].find((p) => p.clientId === clientId && p.idempotencyKey === idempotencyKey));
    },
    findFirst: async ({ where, orderBy }) => {
      const rows = list(t.payment, where);
      if (orderBy) rows.sort((a, b) => b.createdAt - a.createdAt);
      return clone(rows[0]);
    },
    findMany: async ({ where }) => list(t.payment, where).map(clone),
    create: async ({ data }) => {
      const row = { status: "PENDING", failureCode: null, installment: 1, createdAt: new Date(), updatedAt: new Date(), ...data };
      t.payment.set(row.id, row);
      return clone(row);
    },
    updateMany: async ({ where, data }) => {
      const hits = list(t.payment, where);
      hits.forEach((p) => apply(p, data));
      return { count: hits.length };
    },
  };
  fake.providerEvent = {
    createMany: async ({ data }) => {
      let count = 0;
      for (const row of data) if (!t.events.has(row.providerEventId)) { t.events.set(row.providerEventId, row); count += 1; }
      return { count };
    },
  };
  function groupSums(rows, key, sumKeys) {
    const groups = {};
    for (const r of rows) {
      const g = (groups[r[key]] ??= { n: 0, sums: Object.fromEntries(sumKeys.map((k) => [k, 0])) });
      g.n += 1;
      for (const k of sumKeys) g.sums[k] += r[k] ?? 0;
    }
    return Object.entries(groups).map(([v, g]) => ({ [key]: v, _count: { _all: g.n }, _sum: g.sums }));
  }
  fake.paymentTransaction = {
    create: async ({ data }) => {
      maybeFail("transaction");
      if ([...t.tx.values()].some((x) => x.paymentId === data.paymentId)) throw Object.assign(new Error("unique"), { code: "P2002" });
      const row = { id: randomUUID(), createdAt: new Date(), ...data };
      t.tx.set(row.id, row);
      return clone(row);
    },
    findMany: async ({ where, skip, take }) => list(t.tx, where).slice(skip, skip + take).map(clone),
    count: async ({ where }) => list(t.tx, where).length,
    groupBy: async ({ by: [key], where, _sum }) => groupSums(list(t.tx, where), key, Object.keys(_sum ?? {})),
  };
  fake.escrowRecord = {
    create: async ({ data }) => {
      maybeFail("escrow");
      if ([...t.escrow.values()].some((e) => e.orderId === data.orderId)) throw Object.assign(new Error("unique"), { code: "P2002" });
      const row = { id: randomUUID(), createdAt: new Date(), updatedAt: new Date(), payoutPiastres: null, refundedPiastres: null, releasedAt: null, disputeReason: null, disputedAt: null, disputedById: null, ...data };
      t.escrow.set(row.id, row);
      return clone(row);
    },
    findUnique: async ({ where }) => clone([...t.escrow.values()].find((e) => e.orderId === where.orderId)),
    findMany: async ({ where, skip = 0, take = 1000 }) => list(t.escrow, where).slice(skip, skip + take).map(clone),
    count: async ({ where }) => list(t.escrow, where).length,
    updateMany: async ({ where, data }) => {
      const hits = list(t.escrow, where);
      hits.forEach((e) => { apply(e, data); e.updatedAt = new Date(); });
      return { count: hits.length };
    },
    groupBy: async ({ by: [key], where, _sum }) => groupSums(list(t.escrow, where), key, Object.keys(_sum ?? {})),
  };
  fake.escrowEvent = {
    create: async ({ data }) => {
      const row = { id: randomUUID(), createdAt: new Date(), amountPiastres: 0, note: null, actorId: null, ...data };
      t.escrowEvents.set(row.id, row);
      return clone(row);
    },
    findMany: async ({ where }) => list(t.escrowEvents, where).map(clone),
  };
  fake.$transaction = async (fn) => {
    const snapshot = Object.fromEntries(Object.entries(t).map(([k, v]) => [k, copy(v)]));
    try {
      return await fn(fake);
    } catch (error) {
      Object.assign(t, snapshot);
      throw error;
    }
  };
  return fake;
}

module.exports = { fakePrisma };
