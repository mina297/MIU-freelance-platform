const express = require("express");
const { randomUUID } = require("node:crypto");
const { authJsonRequest, authOriginCheck } = require("../auth/authJsonRequest");
const { requireSession } = require("../auth/requireSession");
const { getSessionUser } = require("../auth/sessions");
const { enforceSessionTransport, readSessionCookie, sessionCookieName } = require("../auth/sessionCookie");
const { UUID, requireRoles } = require("../../shared/authorization");
const { writeAudit } = require("../../shared/audit");
const { isPubliclyVisible } = require("./publicSummary");
const { MAX_ITEMS, MAX_IMAGE_BYTES, IMAGE_TYPES, sniffImageType, validatePortfolioItem, presentOwn, presentPublic } = require("./portfolio");

const fileSelect = { select: { id: true, objectKey: true, mediaType: true, size: true, deletedAt: true } };
const itemFields = { id: true, title: true, category: true, summary: true, monthLabel: true, tools: true, description: true, createdAt: true };
const missing = res => res.status(404).json({ ok: false });

function createPortfolioRouter({ getPrisma, allowedOrigins, secureCookies, readObject, objectStore }) {
  const router = express.Router();
  const transport = enforceSessionTransport(secureCookies);
  const auth = requireSession({ getPrisma, secureCookies });
  const student = requireRoles("STUDENT");
  const guarded = [authOriginCheck(allowedOrigins), transport, auth, student];
  const guardedJson = [...authJsonRequest(allowedOrigins), transport, auth, student];
  const cookie = sessionCookieName(secureCookies);
  const removeQuietly = key => objectStore?.remove(key).catch(() => {});

  router.get("/users/me/portfolio", ...guarded, async (req, res) => {
    const items = await getPrisma().portfolioItem.findMany({ where: { ownerId: req.auth.user.id },
      orderBy: { createdAt: "asc" }, select: { ...itemFields, file: fileSelect } });
    res.json({ ok: true, maxItems: MAX_ITEMS, items: items.map(presentOwn) });
  });

  router.post("/users/me/portfolio", ...guardedJson, async (req, res) => {
    const validation = validatePortfolioItem(req.body);
    if (!validation.ok) return res.status(400).json(validation);
    const ownerId = req.auth.user.id;
    const created = await getPrisma().$transaction(async tx => {
      // A no-op update takes the account row lock, so concurrent requests cannot exceed the limit.
      await tx.user.updateMany({ where: { id: ownerId }, data: { updatedAt: new Date() } });
      if (await tx.portfolioItem.count({ where: { ownerId } }) >= MAX_ITEMS) return null;
      const item = await tx.portfolioItem.create({ data: { ownerId, ...validation.data }, select: itemFields });
      await writeAudit(tx, { actorId: ownerId, targetId: item.id, action: "PORTFOLIO_CHANGED" });
      return item;
    });
    if (!created) return res.status(409).json({ ok: false, errors: { form: `You can keep up to ${MAX_ITEMS} portfolio items.` } });
    return res.status(201).json({ ok: true, item: presentOwn({ ...created, file: null }) });
  });

  router.patch("/users/me/portfolio/:id", ...guardedJson, async (req, res) => {
    if (!UUID.test(req.params.id)) return missing(res);
    const validation = validatePortfolioItem(req.body, { partial: true });
    if (!validation.ok) return res.status(400).json(validation);
    const ownerId = req.auth.user.id;
    const updated = await getPrisma().$transaction(async tx => {
      const changed = await tx.portfolioItem.updateMany({ where: { id: req.params.id, ownerId }, data: validation.data });
      if (changed.count !== 1) return false;
      await writeAudit(tx, { actorId: ownerId, targetId: req.params.id, action: "PORTFOLIO_CHANGED" });
      return true;
    });
    return updated ? res.json({ ok: true }) : missing(res);
  });

  router.delete("/users/me/portfolio/:id", ...guarded, async (req, res) => {
    if (!UUID.test(req.params.id)) return missing(res);
    const ownerId = req.auth.user.id;
    const prisma = getPrisma();
    const item = await prisma.$transaction(async tx => {
      await tx.user.updateMany({ where: { id: ownerId }, data: { updatedAt: new Date() } });
      const item = await tx.portfolioItem.findFirst({ where: { id: req.params.id, ownerId }, select: { id: true, file: fileSelect } });
      if (!item) return null;
      await tx.portfolioItem.delete({ where: { id: item.id } });
      if (item.file) await tx.privateFile.update({ where: { id: item.file.id }, data: { deletedAt: new Date() } });
      await writeAudit(tx, { actorId: ownerId, targetId: item.id, action: "PORTFOLIO_CHANGED" });
      return item;
    });
    if (!item) return missing(res);
    if (item.file) void removeQuietly(item.file.objectKey);
    return res.json({ ok: true });
  });

  router.delete("/users/me/portfolio/:id/image", ...guarded, async (req, res) => {
    if (!UUID.test(req.params.id)) return missing(res);
    const ownerId = req.auth.user.id;
    const result = await getPrisma().$transaction(async tx => {
      await tx.user.updateMany({ where: { id: ownerId }, data: { updatedAt: new Date() } });
      const item = await tx.portfolioItem.findFirst({ where: { id: req.params.id, ownerId }, select: { id: true, file: fileSelect } });
      if (!item) return null;
      if (!item.file) return { retired: null };
      await tx.portfolioItem.update({ where: { id: item.id }, data: { fileId: null } });
      await tx.privateFile.update({ where: { id: item.file.id }, data: { deletedAt: new Date() } });
      await writeAudit(tx, { actorId: ownerId, targetId: item.id, action: "PORTFOLIO_CHANGED" });
      return { retired: item.file.objectKey };
    });
    if (!result) return missing(res);
    if (result.retired) void removeQuietly(result.retired);
    return res.json({ ok: true });
  });

  // Raw image bytes: only the three allowed types are parsed; anything else leaves an empty body.
  const rawImage = express.raw({ type: Object.keys(IMAGE_TYPES), limit: MAX_IMAGE_BYTES, inflate: false });
  router.put("/users/me/portfolio/:id/image", ...guarded, rawImage, async (req, res) => {
    if (!UUID.test(req.params.id)) return missing(res);
    const ownerId = req.auth.user.id;
    const prisma = getPrisma();
    const item = await prisma.portfolioItem.findFirst({ where: { id: req.params.id, ownerId }, select: { id: true, file: fileSelect } });
    if (!item) return missing(res);
    const declared = req.get("Content-Type")?.split(";")[0].trim().toLowerCase();
    const body = req.body;
    if (!Buffer.isBuffer(body) || !body.length || sniffImageType(body) !== declared)
      return res.status(415).json({ ok: false, errors: { form: "Send a PNG, JPEG or WebP image up to 5 MB." } });
    if (!objectStore) return res.status(503).json({ ok: false, errors: { form: "Image storage is not configured." } });
    const key = `portfolio/${ownerId}/${randomUUID()}.${IMAGE_TYPES[declared]}`;
    await objectStore.write(key, body, declared);
    let retired;
    try {
      retired = await prisma.$transaction(async tx => {
        await tx.user.updateMany({ where: { id: ownerId }, data: { updatedAt: new Date() } });
        const latest = await tx.portfolioItem.findFirst({ where: { id: item.id, ownerId }, select: { id: true, file: fileSelect } });
        if (!latest) { const error = new Error("Portfolio unavailable."); error.code = "PORTFOLIO_MISSING"; throw error; }
        const file = await tx.privateFile.create({ data: { ownerId, objectKey: key, purpose: "PORTFOLIO",
          filename: `portfolio-${item.id}.${IMAGE_TYPES[declared]}`, mediaType: declared, size: body.length }, select: { id: true } });
        await tx.portfolioItem.update({ where: { id: item.id }, data: { fileId: file.id } });
        if (latest.file) await tx.privateFile.update({ where: { id: latest.file.id }, data: { deletedAt: new Date() } });
        await writeAudit(tx, { actorId: ownerId, targetId: item.id, action: "PORTFOLIO_CHANGED" });
        return latest.file?.objectKey;
      });
    } catch (error) {
      await removeQuietly(key);
      if (error.code === "PORTFOLIO_MISSING") return missing(res);
      throw error;
    }
    if (retired) void removeQuietly(retired);
    return res.json({ ok: true });
  });

  // Public list: only for a published, active student; items without an image stay hidden.
  router.get("/profiles/:id/portfolio", async (req, res) => {
    res.set("Cache-Control", "no-store");
    if (!UUID.test(req.params.id)) return missing(res);
    const prisma = getPrisma();
    const owner = await prisma.user.findUnique({ where: { id: req.params.id },
      select: { id: true, role: true, accountStatus: true, profile: { select: { isPublic: true } } } });
    if (!isPubliclyVisible(owner) || owner.role !== "STUDENT") return missing(res);
    const items = await prisma.portfolioItem.findMany({ where: { ownerId: owner.id, fileId: { not: null } },
      orderBy: { createdAt: "asc" }, select: { ...itemFields, file: fileSelect } });
    return res.json({ ok: true, items: items.filter(item => item.file && !item.file.deletedAt).map(presentPublic) });
  });

  // Image bytes: the owner always, everyone else only while the profile is published.
  router.get("/portfolio/:itemId/image", async (req, res) => {
    if (!UUID.test(req.params.itemId)) return missing(res);
    const prisma = getPrisma();
    const item = await prisma.portfolioItem.findUnique({ where: { id: req.params.itemId },
      select: { ownerId: true, file: fileSelect,
        owner: { select: { id: true, role: true, accountStatus: true, profile: { select: { isPublic: true } } } } } });
    const file = item?.file;
    if (!file || file.deletedAt || !IMAGE_TYPES[file.mediaType] || file.size < 1 || file.size > MAX_IMAGE_BYTES) return missing(res);
    let viewer = null;
    const token = readSessionCookie(req, cookie);
    if (token) viewer = await getSessionUser(token, prisma).catch(() => null);
    const isOwner = viewer?.id === item.ownerId && viewer.accountStatus === "ACTIVE";
    if (!isOwner && (!isPubliclyVisible(item.owner) || item.owner.role !== "STUDENT")) return missing(res);
    if (!readObject) return res.status(503).json({ ok: false });
    const body = await readObject(file.objectKey);
    if (!Buffer.isBuffer(body) || body.length !== file.size) throw new Error("Invalid private object.");
    res.set({ "Content-Type": file.mediaType, "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'; sandbox",
      "Cross-Origin-Resource-Policy": "same-site", "Cache-Control": "no-store" });
    return res.send(body);
  });
  return router;
}

module.exports = { createPortfolioRouter };
