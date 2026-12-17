const { AppError } = require("../shared/errors");

// Authorization contract: a session middleware (owned by the accounts module)
// must set req.user = { id, role, accountStatus, verificationStatus } using the
// Prisma enum values. Until it exists nothing sets req.user, so protected routes
// answer 401 instead of trusting any client-supplied identity.
function requireAuth(req, res, next) {
  if (!req.user) return next(new AppError(401, "UNAUTHENTICATED", "Sign in to continue."));
  if (req.user.accountStatus !== "ACTIVE") {
    return next(new AppError(403, "ACCOUNT_INACTIVE", "This account cannot perform this action."));
  }
  next();
}

function requireRole(...roles) {
  return (req, res, next) =>
    roles.includes(req.user?.role)
      ? next()
      : next(new AppError(403, "FORBIDDEN", "You do not have access to this resource."));
}

module.exports = { requireAuth, requireRole };
