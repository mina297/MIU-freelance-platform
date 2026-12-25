const express = require("express");
const { authJsonRequest, authOriginCheck } = require("../auth/authJsonRequest");
const { requireSession } = require("../auth/requireSession");
const { enforceSessionTransport } = require("../auth/sessionCookie");
const { UUID, requireRoles } = require("../../shared/authorization");
const { writeAudit } = require("../../shared/audit");
const { isPubliclyVisible } = require("./publicSummary");
const { validateSettings } = require("./profileSettings");
const { publicPolicy, publicPresence, setProfileRobots } = require("./profilePrivacy");
const TEXT = { headline: 120, shortBio: 500, about: 5000, experience: 5000, location: 120,
  organizationName: 150, fieldOfStudy: 150, yearLabel: 80, availability: 100 };
function validateProfile(input) {
  const errors = {};
  if (!input || typeof input !== "object" || Array.isArray(input) ||
      Object.keys(input).some(key => !["version", "isPublic", "data", "identity"].includes(key)) ||
      !Number.isSafeInteger(input.version) || input.version < 0 || typeof input.isPublic !== "boolean" ||
      !input.data || typeof input.data !== "object" || Array.isArray(input.data))
    return { ok: false, errors: { form: "Send valid profile fields and version." } };
  const data = {};
  if (input.identity !== undefined && (!input.identity || typeof input.identity !== "object" ||
      Object.keys(input.identity).some(key => !["firstName", "lastName"].includes(key)) ||
      ["firstName", "lastName"].some(key => typeof input.identity[key] !== "string" ||
        !input.identity[key].trim() || input.identity[key].length > 80)))
    errors.form = "Enter a first and last name of up to 80 characters each.";
  for (const [key, value] of Object.entries(input.data)) {
    if (Object.hasOwn(TEXT, key)) {
      if (typeof value !== "string" || value.length > TEXT[key]) errors[key] = `Use up to ${TEXT[key]} characters.`;
      else data[key] = value.trim();
    } else if (["skills", "languages"].includes(key)) {
      if (!Array.isArray(value) || value.length > 30 || value.some(v => typeof v !== "string" || !v.trim() || v.length > 80))
        errors[key] = "Use up to 30 short text entries.";
      else data[key] = [...new Set(value.map(v => v.trim()))];
    } else if (key === "links") {
      if (!Array.isArray(value) || value.length > 5 || value.some(v => {
        try { const url = new URL(v); return typeof v !== "string" || v.length > 500 || url.protocol !== "https:" || !!url.username || !!url.password; }
        catch { return true; }
      })) errors.links = "Use up to five HTTPS links.";
      else data.links = value;
    } else if (key === "rateEGP") {
      if (value !== null && (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > 1000000 || Math.abs(Math.round(value * 100) - value * 100) > 0.000001))
        errors.rateEGP = "Enter a valid EGP amount with up to two decimals.";
      else data.rateEGP = value;
    } else if (key === "preferences") {
      if (!value || typeof value !== "object" || Array.isArray(value) ||
          Object.keys(value).some(k => !["language", "appearance"].includes(k)) ||
          !["en", "ar"].includes(value.language) || !["light", "dark", "system"].includes(value.appearance))
        errors.form = "Choose a supported language and appearance.";
      else data.preferences = { language: value.language, appearance: value.appearance };
    } else if (key === "settings") {
      if (!validateSettings(value)) errors.form = "Send valid profile settings.";
      else data.settings = value;
    } else errors.form = "Only editable profile fields are allowed.";
  }
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, data };
}
const accountSelect = { id: true, firstName: true, lastName: true, role: true, accountStatus: true, verificationStatus: true };
function present(user, record, own) {
  const data = { ...record?.data };
  // Seeded profiles stored the rate as text; the validator and the pages expect a number.
  if (typeof data.rateEGP === "string") {
    const rate = Number(data.rateEGP);
    data.rateEGP = data.rateEGP.trim() && Number.isFinite(rate) ? rate : null;
  }
  const { preferences, settings, ...publicData } = data;
  if (settings?.privacy?.showRate === false) delete publicData.rateEGP;
  if (settings?.privacy?.showOnline === false) delete publicData.availability;
  if (settings?.privacy?.showContact === false) delete publicData.links;
  return { id: user.id, displayName: `${user.firstName} ${user.lastName}`, role: user.role,
    verified: user.verificationStatus === "APPROVED", data: own ? data : publicData,
    ...publicPolicy({ ...user, profile: record }),
    ...(own ? { version: record?.version ?? 0, isPublic: record?.isPublic ?? false } : {}) };
}
function createProfileRouter({ getPrisma, allowedOrigins, secureCookies }) {
  const router = express.Router();
  const auth = requireSession({ getPrisma, secureCookies });
  const transport = enforceSessionTransport(secureCookies);
  const roles = requireRoles("STUDENT", "CLIENT");
  router.get("/users/me/profile", authOriginCheck(allowedOrigins), transport, auth, roles, async (req, res) => {
    setProfileRobots(res);
    const prisma = getPrisma();
    const user = await prisma.user.findUnique({ where: { id: req.auth.user.id }, select: accountSelect });
    const profile = await prisma.profile.findUnique({ where: { userId: req.auth.user.id } });
    res.json({ ok: true, profile: present(user, profile, true) });
  });
  router.post("/users/me/profile", ...authJsonRequest(allowedOrigins), transport, auth, roles, async (req, res) => {
    const validation = validateProfile(req.body);
    if (!validation.ok) return res.status(400).json(validation);
    const userId = req.auth.user.id;
    try {
      const result = await getPrisma().$transaction(async tx => {
        // Account ID and badges are always derived from authenticated server state.
        const current = await tx.profile.findUnique({ where: { userId } });
        if ((current?.version ?? 0) !== req.body.version) return false;
        if (!current) await tx.profile.create({ data: { userId, data: validation.data, version: 1, isPublic: req.body.isPublic } });
        else {
          const updated = await tx.profile.updateMany({ where: { userId, version: req.body.version },
            data: { data: validation.data, version: { increment: 1 }, isPublic: req.body.isPublic } });
          if (updated.count !== 1) return false;
        }
        if (req.body.identity) await tx.user.update({ where: { id: userId }, data: {
          firstName: req.body.identity.firstName.trim(), lastName: req.body.identity.lastName.trim(),
        } });
        await writeAudit(tx, { actorId: userId, targetId: userId, action: "PROFILE_UPDATED" });
        const user = await tx.user.findUnique({ where: { id: userId }, select: accountSelect });
        return present(user, { data: validation.data, version: req.body.version + 1, isPublic: req.body.isPublic }, true);
      });
      if (!result) return res.status(409).json({ ok: false, errors: { form: "Profile changed elsewhere. Reload before saving." } });
      return res.json({ ok: true, profile: result });
    } catch (error) {
      if (error.code === "P2002") return res.status(409).json({ ok: false, errors: { form: "Profile changed elsewhere. Reload before saving." } });
      throw error;
    }
  });
  router.get("/profiles/:id", async (req, res) => {
    res.set("Cache-Control", "no-store");
    setProfileRobots(res);
    if (!UUID.test(req.params.id)) return res.status(404).json({ ok: false });
    const user = await getPrisma().user.findUnique({ where: { id: req.params.id }, select: { ...accountSelect, profile: true } });
    if (!isPubliclyVisible(user)) return res.status(404).json({ ok: false });
    const profile = present(user, user.profile, false);
    profile.presence = await publicPresence(getPrisma(), user);
    setProfileRobots(res, profile.searchIndexable);
    return res.json({ ok: true, profile });
  });
  return router;
}
module.exports = { createProfileRouter, validateProfile };
