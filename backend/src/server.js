const path = require("node:path");
require("dotenv").config({ path: path.resolve(__dirname, "../.env"), quiet: true });
const app = require("./app");

const PORT = process.env.PORT || 3099;

const server = app.listen(PORT);

server.on("listening", () => {
  console.log(`MIU backend running on http://localhost:${PORT}`);
  console.log(`Health endpoint: http://localhost:${PORT}/api/v1/health`);
});

// Open the first database connection now and keep one warm, so a login never pays
// the connection setup. Failures are ignored here; requests report their own errors.
const prisma = require("./config/prisma");
// Login overlaps up to three queries, so keep three connections open, not one.
const warm = () => Promise.all([1, 2, 3].map(() => prisma.$queryRaw`SELECT 1`.catch(() => {})));
void warm();
setInterval(warm, 60 * 1000).unref();

const { createDeliveryWorker } = require("./modules/communication/deliveryWorker");
const deliveryWorker = createDeliveryWorker({ prisma });
const backgroundTick = () => deliveryWorker.tick().catch(() => console.error("Background maintenance unavailable; it will retry."));
void backgroundTick();
const deliveryTimer = setInterval(backgroundTick, 60000);
deliveryTimer.unref();
server.on("close", () => clearInterval(deliveryTimer));

server.on("error", (error) => {
  console.error(`Failed to start MIU backend on port ${PORT}: ${error.message}`);
  process.exitCode = 1;
});
