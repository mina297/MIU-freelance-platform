const path = require("node:path");
require("dotenv").config({ path: path.resolve(__dirname, "../.env"), quiet: true });
const app = require("./app");

const PORT = process.env.PORT || 3099;

const server = app.listen(PORT);

server.on("listening", () => {
  console.log(`MIU backend running on http://localhost:${PORT}`);
  console.log(`Health endpoint: http://localhost:${PORT}/api/v1/health`);
});

server.on("error", (error) => {
  console.error(`Failed to start MIU backend on port ${PORT}: ${error.message}`);
  process.exitCode = 1;
});
