const express = require("express");
const { requireAuth, requireRole } = require("../../middleware/authorize");
const { AppError } = require("../../shared/errors");
const { createMessagesService } = require("./messages");
const { createNotificationsService } = require("./notifications");
const { MAX_ATTACHMENT_BYTES } = require("./validation");
function createCommunicationRouter({ prisma, objectStore, readObject, messages = createMessagesService({ prisma, objectStore, readObject }), notifications = createNotificationsService({ prisma }) }) {
  const router = express.Router();
  const participant = [requireAuth, requireRole("CLIENT", "STUDENT")];
  router.use(["/notifications", "/orders/:id/messages", "/orders/:id/attachments"], (req, res, next) => { res.set("Cache-Control", "no-store"); next(); });
  router.get("/orders/:id/messages", ...participant, async (req, res) => res.json(await messages.list(req.user, req.params.id, req.query)));
  router.post("/orders/:id/messages", ...participant, async (req, res) => {
    const result = await messages.send(req.user, req.params.id, req.body, req.get("Idempotency-Key")); res.status(result.created ? 201 : 200).json(result);
  });
  router.post("/orders/:id/messages/read", ...participant, async (req, res) => res.json(await messages.markRead(req.user, req.params.id, req.body)));
  router.get("/orders/:id/attachments", ...participant, async (req, res) => res.json(await messages.uploads(req.user, req.params.id)));
  router.post("/orders/:id/attachments", ...participant, express.raw({ type: () => true, limit: MAX_ATTACHMENT_BYTES, inflate: false }), async (req, res) => {
    const result = await messages.upload(req.user, req.params.id, { filename: req.get("X-File-Name"), mediaType: req.get("Content-Type")?.split(";")[0].trim().toLowerCase(), body: req.body }, req.get("Idempotency-Key"));
    res.status(result.created ? 201 : 200).json(result);
  });
  router.delete("/orders/:id/attachments/:attachmentId", ...participant, async (req, res) => res.json(await messages.removeUpload(req.user, req.params.id, req.params.attachmentId)));
  router.get("/orders/:id/attachments/:attachmentId/download", ...participant, async (req, res) => {
    const file = await messages.download(req.user, req.params.id, req.params.attachmentId);
    res.set({ "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'; sandbox" });
    res.attachment(file.filename); res.set("Content-Type", "application/octet-stream"); res.send(file.body);
  });
  router.get("/notifications", requireAuth, async (req, res) => res.json(await notifications.list(req.user, req.query)));
  router.get("/notifications/unread-count", requireAuth, async (req, res) => res.json(await notifications.count(req.user)));
  router.get("/notifications/preferences", requireAuth, async (req, res) => res.json(await notifications.preferences(req.user)));
  router.patch("/notifications/preferences", ...participant, async (req, res) => res.json(await notifications.savePreferences(req.user, req.body)));
  router.post("/notifications/:id/read", requireAuth, async (req, res) => res.json(await notifications.markRead(req.user, req.params.id)));
  router.use((error, req, res, next) => {
    if (error?.code === "P2021" && /OrderMessage|OrderAttachment|OrderMessageRead|Notification/.test(`${error.meta?.modelName} ${error.message}`))
      return next(new AppError(503, "FEATURE_UNAVAILABLE", "Communication is not available in this environment yet."));
    if (error.type === "entity.too.large") return next(new AppError(413, "FILE_TOO_LARGE", "Choose a file up to 10 MB."));
    next(error);
  });
  return router;
}
module.exports = { createCommunicationRouter };
