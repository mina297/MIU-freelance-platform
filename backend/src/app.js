const express = require("express");

const { createHelpRouter } = require("./modules/help/help.routes");

const app = express();

app.use(express.json());

app.get("/api/v1/health", (req, res) => {
  res.status(200).json({
    status: "ok",
    message: "MIU backend is running",
  });
});

// Public Help Center list. No account is required, and the articles are not
// read from the database. The data and error envelopes follow the draft API
// contract until Member 1 confirms the shared route convention.
app.use("/api/v1/help", createHelpRouter());

module.exports = app;
