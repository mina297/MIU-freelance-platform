const express = require("express");
const { createRegistrationRouter } = require("./features/auth/registerRoute");
const { createLoginRouter } = require("./features/auth/loginRoute");
const { createGoogleRouter } = require("./features/auth/googleRoutes");
const { createSessionRouter } = require("./features/auth/sessionRoutes");
const { createSecurityRouter } = require("./features/auth/securityRoutes");
const { createProfileRouter } = require("./features/profiles/profileRoutes");
const { createFileRouter } = require("./features/files/fileRoutes");
const { createPortfolioRouter } = require("./features/profiles/portfolioRoutes");
const { createAvatarRouter } = require("./features/profiles/avatarRoutes");
const { createSupabaseObjectReader, createSupabaseObjectStore } = require("./shared/privateFiles");
const { createAuthLimits } = require("./features/auth/authLimits");
const { createPostgresRateLimitStore } = require("./features/auth/rateLimitStore");
const { trustedProxySetting } = require("./features/auth/trustedProxy");
const { attachSessionUser } = require("./features/auth/attachSessionUser");
const { createCommunicationRouter } = require("./modules/communication/routes");
const { createAssistantRouter } = require("./modules/assistant/routes");
const routes = require("./routes");
const { createStripeRouter, createStripeWebhookRouter } = require("./modules/payments/stripe.routes");
const { notFoundHandler, errorHandler: moduleErrorHandler } = require("./middleware/errorHandler");
const { isInvalidTextError } = require("./shared/databaseErrors");

function createApp({
  getPrisma = () => require("./config/prisma"),
  secureCookies = process.env.NODE_ENV === "production",
  allowedOrigins = process.env.AUTH_ALLOWED_ORIGINS
    ? process.env.AUTH_ALLOWED_ORIGINS.split(",").map(origin => origin.trim()).filter(Boolean)
    : process.env.NODE_ENV === "production" ? [] : [
      "http://localhost:5173", "http://127.0.0.1:5173",
      "http://localhost:3099", "http://127.0.0.1:3099",
    ],
  loginLimit,
  rateLimitStore,
  rateLimitSecret = process.env.AUTH_RATE_LIMIT_SECRET,
  trustedProxies = process.env.AUTH_TRUSTED_PROXIES,
  mailer,
  recoveryEvent,
  readObject = createSupabaseObjectReader(),
  objectStore = createSupabaseObjectStore(),
  googleClientId = process.env.GOOGLE_CLIENT_ID,
  verifyGoogleCredential,
  aiProvider,
  stripePayments = require("./modules/payments").stripe,
} = {}) {
  const app = express();
  app.disable("x-powered-by");
  app.use((req, res, next) => { res.set("X-Content-Type-Options", "nosniff"); next(); });
  // Stripe verifies the original bytes. Keep this before every JSON parser/session router.
  const paymentRoutes = createStripeWebhookRouter(stripePayments);
  app.use(paymentRoutes);
  app.set("trust proxy", trustedProxySetting(trustedProxies));
  const sharedRateLimitStore = rateLimitStore ?? createPostgresRateLimitStore(getPrisma);
  const authLimits = createAuthLimits({ store: sharedRateLimitStore, secret: rateLimitSecret, loginLimit });

  app.get("/api/v1/health", (req, res) => {
    res.status(200).json({
      status: "ok",
      message: "MIU backend is running",
    });
  });

  app.use("/api/v1/auth", createRegistrationRouter({ getPrisma, allowedOrigins, authLimits }));
  app.use("/api/v1/auth", createLoginRouter({ getPrisma, secureCookies, allowedOrigins, authLimits }));
  app.use("/api/v1/auth", createGoogleRouter({ getPrisma, secureCookies, allowedOrigins, authLimits, googleClientId, verifyCredential: verifyGoogleCredential }));
  app.use("/api/v1", createSessionRouter({ getPrisma, secureCookies, allowedOrigins }));
  app.use("/api/v1", createSecurityRouter({ getPrisma, secureCookies, allowedOrigins, mailer, recoveryEvent, authLimits }));
  app.use("/api/v1", createProfileRouter({ getPrisma, secureCookies, allowedOrigins }));
  app.use("/api/v1", createAvatarRouter({ getPrisma, secureCookies, allowedOrigins, readObject, objectStore }));
  app.use("/api/v1", createPortfolioRouter({ getPrisma, secureCookies, allowedOrigins, readObject, objectStore }));
  app.use("/api/v1", createFileRouter({ getPrisma, secureCookies, allowedOrigins, readObject }));

  // Marketplace, finance and committee modules keep their own JSON parsing,
  // 404 and error format; account routes above keep the stricter auth parsing.
  const moduleApi = express.Router();
  moduleApi.use(attachSessionUser({ getPrisma, secureCookies, allowedOrigins }));
  moduleApi.use(express.json());
  moduleApi.use(createStripeRouter(stripePayments));
  const lazyCommunicationPrisma = new Proxy({}, { get: (_, key) => {
    const client = getPrisma(); const value = client[key];
    return typeof value === "function" ? value.bind(client) : value;
  } });
  moduleApi.use(createCommunicationRouter({ prisma: lazyCommunicationPrisma, objectStore, readObject }));
  moduleApi.use(createAssistantRouter({ prisma: lazyCommunicationPrisma, allowedOrigins, rateLimitStore: sharedRateLimitStore, rateLimitSecret, provider: aiProvider }));
  moduleApi.use(routes);
  moduleApi.use(notFoundHandler);
  moduleApi.use(moduleErrorHandler);
  app.use("/api/v1", moduleApi);

  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    const knownErrors = {
      "entity.parse.failed": [400, "Send a valid JSON object."],
      "entity.too.large": [413, "The request body is too large."],
      "encoding.unsupported": [415, "Use an uncompressed JSON request."],
      "charset.unsupported": [415, "Use UTF-8 JSON."],
    };
    const known = Object.hasOwn(knownErrors, error.type) ? knownErrors[error.type]
      : isInvalidTextError(error) || error instanceof URIError ? [400, "The request contains characters that are not supported."] : undefined;
    const [status, message] = known ||
      [500, "Unable to complete the request. Try again later."];
    // Never echo the parser body, database error, credentials or stack trace.
    res.set("Cache-Control", "no-store");
    res.status(status).json({ ok: false, errors: { form: message } });
  });

  return app;
}

module.exports = createApp();
module.exports.createApp = createApp;
