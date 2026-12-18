const express = require("express");
const { randomBytes } = require("node:crypto");
const { authJsonRequest } = require("./authJsonRequest");
const { verifyGoogleCredential } = require("./googleCredential");
const { hashPassword } = require("./passwords");
const { createSession, revokeSession } = require("./sessions");
const { ACCOUNT_FIELDS, toAccountSummary } = require("./accountSummary");
const { sessionCookieName, sessionCookieOptions, readSessionCookie, enforceSessionTransport } = require("./sessionCookie");

const ROLES = Object.freeze({ student: "STUDENT", client: "CLIENT" });
const hasOnly = (value, keys) => value && typeof value === "object" && !Array.isArray(value) &&
  Object.keys(value).every(key => keys.includes(key));
const unavailable = { ok: false, errors: { form: "Google sign-in is unavailable. Use the email form." } };
const rejected = { ok: false, errors: { form: "Google could not verify this sign-in. Try again." } };

function createGoogleRouter({ getPrisma, secureCookies, allowedOrigins, authLimits, googleClientId = process.env.GOOGLE_CLIENT_ID,
  verifyCredential = verifyGoogleCredential }) {
  const router = express.Router();
  const name = sessionCookieName(secureCookies);
  const options = sessionCookieOptions(secureCookies);

  async function startSession(req, res, prisma, userId, status) {
    const oldToken = readSessionCookie(req, name);
    const session = await prisma.$transaction(async tx => {
      const created = await createSession(userId, tx);
      if (created && oldToken) await revokeSession(oldToken, tx);
      return created;
    });
    if (!session) return res.status(401).json({ ok: false, errors: { form: "This account is unavailable." } });
    res.cookie(name, session.token, { ...options, expires: session.expiresAt });
    const user = await prisma.user.findUnique({ where: { id: userId }, select: ACCOUNT_FIELDS });
    return res.status(status).json({ ok: true, user: toAccountSummary(user) });
  }

  router.post("/google", ...authJsonRequest(allowedOrigins), enforceSessionTransport(secureCookies), authLimits.middleware("loginIP"), async (req, res) => {
    if (!googleClientId) return res.status(503).json(unavailable);
    if (!hasOnly(req.body, ["credential"])) return res.status(400).json(rejected);
    const claims = await verifyCredential(req.body.credential, googleClientId);
    if (!claims) return res.status(401).json(rejected);
    const prisma = getPrisma();
    const linked = await prisma.user.findUnique({ where: { googleSubject: claims.subject }, select: { id: true, accountStatus: true } });
    if (linked) {
      if (linked.accountStatus !== "ACTIVE") return res.status(401).json({ ok: false, errors: { form: "This account is unavailable." } });
      return startSession(req, res, prisma, linked.id, 200);
    }
    // Never link by email: password accounts do not prove email ownership.
    const sameEmail = await prisma.user.findUnique({ where: { email: claims.email }, select: { id: true } });
    if (sameEmail) return res.status(409).json({ ok: false, code: "EMAIL_IN_USE",
      errors: { form: "An account with this email already exists. Sign in with your email and password." } });
    return res.status(200).json({ ok: true, needsRegistration: true,
      profile: { email: claims.email, firstName: claims.firstName, lastName: claims.lastName } });
  });

  router.post("/google/register", ...authJsonRequest(allowedOrigins), enforceSessionTransport(secureCookies), authLimits.middleware("registerIP"), async (req, res) => {
    if (!googleClientId) return res.status(503).json(unavailable);
    const body = req.body;
    if (!hasOnly(body, ["credential", "role", "country", "acceptTerms", "emailSubscription"]))
      return res.status(400).json({ ok: false, errors: { form: "Only registration fields are allowed." } });
    const errors = {};
    if (typeof body.role !== "string" || !Object.hasOwn(ROLES, body.role)) errors.role = "Choose Student or Client.";
    if (body.country !== "Egypt") errors.country = "Choose an available country.";
    if (body.acceptTerms !== true) errors.acceptTerms = "Accept the terms to create an account.";
    if (body.emailSubscription !== undefined && typeof body.emailSubscription !== "boolean")
      errors.emailSubscription = "Choose whether to subscribe to emails.";
    if (Object.keys(errors).length) return res.status(400).json({ ok: false, errors });
    const claims = await verifyCredential(body.credential, googleClientId);
    if (!claims) return res.status(401).json(rejected);
    if (body.role === "student" && !claims.email.endsWith("@miuegypt.edu.eg"))
      return res.status(400).json({ ok: false, errors: { form: "Use your university email ending in @miuegypt.edu.eg." } });
    const prisma = getPrisma();
    let user;
    try {
      // The password is random and never disclosed: this account signs in with Google
      // until its owner chooses a password through the recovery flow.
      user = await prisma.user.create({ data: { firstName: claims.firstName, lastName: claims.lastName, email: claims.email,
        googleSubject: claims.subject, passwordHash: await hashPassword(randomBytes(32).toString("hex")),
        role: ROLES[body.role], country: body.country, emailSubscription: body.emailSubscription ?? false,
        termsAcceptedAt: new Date(), accountStatus: "ACTIVE", verificationStatus: "PENDING" }, select: { id: true } });
    } catch (error) {
      if (error.code === "P2002") return res.status(409).json({ ok: false, code: "EMAIL_IN_USE",
        errors: { form: "An account with this email already exists. Sign in with your email and password." } });
      throw error;
    }
    return startSession(req, res, prisma, user.id, 201);
  });
  return router;
}

module.exports = { createGoogleRouter };
