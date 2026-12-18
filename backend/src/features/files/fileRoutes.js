const express = require("express");
const { requireSession } = require("../auth/requireSession");
const { authOriginCheck } = require("../auth/authJsonRequest");
const { enforceSessionTransport } = require("../auth/sessionCookie");
const { createPrivateFileAccess, createSupabaseObjectReader } = require("../../shared/privateFiles");
function createFileRouter({ getPrisma, allowedOrigins, secureCookies, readObject = createSupabaseObjectReader() }) {
  const router = express.Router();
  const read = createPrivateFileAccess({ getPrisma, readObject });
  router.get("/files/:id/download", authOriginCheck(allowedOrigins), enforceSessionTransport(secureCookies),
    requireSession({ getPrisma, secureCookies }), async (req, res) => {
      const file = await read(req.auth.user, req.params.id);
      if (!file) return res.status(404).json({ ok: false });
      res.set("X-Content-Type-Options", "nosniff");
      res.set("Content-Security-Policy", "default-src 'none'; sandbox");
      res.set("Content-Type", "application/octet-stream");
      res.attachment(file.filename.replace(/[\r\n/\\]/g, "_"));
      res.set("Content-Type", "application/octet-stream");
      return res.send(file.body);
    });
  return router;
}
module.exports = { createFileRouter };
