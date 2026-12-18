const express = require("express");
const { validateRegistration } = require("./registrationValidation");
const { registerUser } = require("./registerUser");
const { authJsonRequest } = require("./authJsonRequest");

function createRegistrationRouter({ getPrisma, allowedOrigins, authLimits }) {
  const router = express.Router();

  router.post("/register", ...authJsonRequest(allowedOrigins), authLimits.middleware("registerIP"), async (req, res) => {
    // Reject malformed input before initializing any database connection.
    const validation = validateRegistration(req.body);
    if (!validation.ok) return res.status(400).json(validation);

    const result = await registerUser(req.body, getPrisma());
    const status = result.ok ? 201 : result.code === "EMAIL_IN_USE" ? 409 : 400;
    return res.status(status).json(result);
  });

  return router;
}

module.exports = { createRegistrationRouter };
