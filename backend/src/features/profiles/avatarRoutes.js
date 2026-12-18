const express = require("express");
const { randomUUID } = require("node:crypto");
const { authOriginCheck } = require("../auth/authJsonRequest");
const { requireSession } = require("../auth/requireSession");
const { getSessionUser } = require("../auth/sessions");
const { enforceSessionTransport, readSessionCookie, sessionCookieName } = require("../auth/sessionCookie");
const { UUID, requireRoles } = require("../../shared/authorization");
const { writeAudit } = require("../../shared/audit");
const { isPubliclyVisible } = require("./publicSummary");
const { IMAGE_TYPES, sniffImageType } = require("./portfolio");
const MAX_BYTES = 2_000_000;

function createAvatarRouter({ getPrisma, allowedOrigins, secureCookies, objectStore, readObject }) {
  const router = express.Router();
  const guarded = [authOriginCheck(allowedOrigins), enforceSessionTransport(secureCookies),
    requireSession({ getPrisma, secureCookies }), requireRoles("STUDENT", "CLIENT")];
  const files = ownerId => ({ ownerId, purpose: "PROFILE_PHOTO", deletedAt: null });
  const removeQuietly = async key => { try { await objectStore?.remove(key); } catch { /* Retired objects remain inaccessible. */ } };
  async function change(req, res, uploading) {
    const ownerId = req.auth.user.id;
    const type = req.get("Content-Type")?.split(";")[0].trim().toLowerCase();
    if (uploading && (!Buffer.isBuffer(req.body) || !req.body.length || sniffImageType(req.body) !== type))
      return res.status(415).json({ ok: false, errors: { form: "Choose a PNG, JPG or WebP image up to 2 MB." } });
    if (uploading && !objectStore)
      return res.status(503).json({ ok: false, errors: { form: "Image storage is not configured." } });
    const key = uploading ? `avatars/${ownerId}/${randomUUID()}.${IMAGE_TYPES[type]}` : null;
    if (key) await objectStore.write(key, req.body, type);
    let retired;
    try {
      retired = await getPrisma().$transaction(async tx => {
        // Serialize replacements so simultaneous uploads leave one active photo.
        await tx.user.updateMany({ where: { id: ownerId }, data: { updatedAt: new Date() } });
        const previous = await tx.privateFile.findMany({ where: files(ownerId) });
        await tx.privateFile.updateMany({ where: files(ownerId), data: { deletedAt: new Date() } });
        if (key) await tx.privateFile.create({ data: { ownerId, purpose: "PROFILE_PHOTO", objectKey: key,
          filename: `profile.${IMAGE_TYPES[type]}`, mediaType: type, size: req.body.length } });
        await writeAudit(tx, { actorId: ownerId, targetId: ownerId, action: "PROFILE_UPDATED" });
        return previous;
      });
    } catch (error) {
      if (key) await removeQuietly(key);
      throw error;
    }
    // Cleanup is best effort and does not hold up the user's response.
    for (const file of retired) void removeQuietly(file.objectKey);
    return res.json({ ok: true });
  }
  router.put("/users/me/profile/image", ...guarded,
    express.raw({ type: Object.keys(IMAGE_TYPES), limit: MAX_BYTES, inflate: false }),
    (req, res) => change(req, res, true));
  router.delete("/users/me/profile/image", ...guarded, (req, res) => change(req, res, false));
  router.get("/profiles/:id/image", async (req, res) => {
    res.set("Cache-Control", "no-store");
    const missing = () => res.status(404).json({ ok: false });
    if (!UUID.test(req.params.id)) return missing();
    const prisma = getPrisma();
    const owner = await prisma.user.findUnique({ where: { id: req.params.id },
      select: { id: true, role: true, accountStatus: true, profile: { select: { isPublic: true } } } });
    if (!owner || owner.accountStatus !== "ACTIVE") return missing();
    if (!isPubliclyVisible(owner)) {
      const token = readSessionCookie(req, sessionCookieName(secureCookies));
      const viewer = token ? await getSessionUser(token, prisma) : null;
      if (viewer?.id !== owner.id) return missing();
    }
    const file = await prisma.privateFile.findFirst({ where: files(owner.id) });
    if (!file || !IMAGE_TYPES[file.mediaType] || file.size < 1 || file.size > MAX_BYTES) return missing();
    if (!readObject) return res.status(503).json({ ok: false });
    const body = await readObject(file.objectKey);
    if (!Buffer.isBuffer(body) || body.length !== file.size) throw new Error("Invalid profile image.");
    res.set({ "Content-Type": file.mediaType, "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox", "Cross-Origin-Resource-Policy": "same-site" });
    return res.send(body);
  });
  return router;
}
module.exports = { createAvatarRouter };
