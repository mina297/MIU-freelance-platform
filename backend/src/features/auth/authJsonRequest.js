const express = require("express");

function authOriginCheck(allowedOrigins) {
  return (req, res, next) => {
    res.set("Cache-Control", "no-store");
    const origin = req.get("Origin");
    if ((origin && !allowedOrigins.includes(origin)) || req.get("Sec-Fetch-Site") === "cross-site") {
      return res.status(403).json({ ok: false, errors: { form: "This request origin is not allowed." } });
    }
    next();
  };
}

function authJsonRequest(allowedOrigins) {
  return [authOriginCheck(allowedOrigins), (req, res, next) => {
    const mediaType = req.get("Content-Type")?.split(";")[0].trim().toLowerCase();
    if (mediaType !== "application/json") {
      return res.status(415).json({ ok: false, errors: { form: "Send the request as application/json." } });
    }
    next();
  }, express.json({ limit: "16kb", inflate: false })];
}

module.exports = { authJsonRequest, authOriginCheck };
