const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");

const backendRoot = path.resolve(__dirname, "..");
const redact = text => String(text).replace(/(?:sk|pk|rk)_(?:test|live)_[A-Za-z0-9]+|whsec_[A-Za-z0-9]+/g, "[redacted]");

function cliBinary() {
  const directory = path.dirname(require.resolve("@stripe/cli/package.json"));
  const platforms = require(path.join(directory, "platforms.json"));
  const platform = platforms[`${process.platform}-${process.arch}`];
  if (!platform) throw new Error("Stripe CLI is unavailable on this platform.");
  const vendor = path.join(directory, "vendor", "bin", platform.bin);
  const binary = fs.existsSync(vendor) ? vendor : require(path.join(directory, "resolve-platform.js"))(platform);
  if (!binary) throw new Error("Install the backend development dependencies first.");
  return binary;
}

function startStripeListener({ secretKey, forwardTo, onReady, onDelivery, logger = message => console.log(message) }) {
  if (!/^sk_test_[A-Za-z0-9]+$/.test(secretKey || "")) throw new Error("A Stripe test key is required.");
  const target = new URL(forwardTo);
  if (target.protocol !== "http:" || !["localhost", "127.0.0.1"].includes(target.hostname)) throw new Error("Forward Stripe sandbox events only to a local HTTP server.");
  const child = spawn(cliBinary(), ["listen", "--events", "payment_intent.succeeded,payment_intent.payment_failed", "--forward-to", forwardTo], {
    cwd: backendRoot, windowsHide: true,
    env: { ...process.env, STRIPE_API_KEY: secretKey, STRIPE_NO_COLOR: "1" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let pending = "";
  let ready = false;
  const consume = chunk => {
    pending += chunk.toString();
    const lines = pending.split(/\r?\n/);
    pending = lines.pop();
    for (const line of lines) {
      const secret = line.match(/whsec_[A-Za-z0-9]+/);
      if (secret && !ready) { ready = true; onReady(secret[0]); }
      onDelivery?.(line);
      logger(redact(line));
    }
    if (pending.length > 16000) pending = pending.slice(-16000);
  };
  child.stdout.on("data", consume);
  child.stderr.on("data", consume);
  child.on("error", () => logger("Stripe listener could not start."));
  return child;
}

function saveWebhookSecret(secret) {
  const envPath = path.join(backendRoot, ".env");
  let source = fs.readFileSync(envPath, "utf8");
  const line = /^STRIPE_WEBHOOK_SECRET=.*$/m;
  source = line.test(source) ? source.replace(line, `STRIPE_WEBHOOK_SECRET=${secret}`) : `${source}\nSTRIPE_WEBHOOK_SECRET=${secret}\n`;
  fs.writeFileSync(envPath, source);
  // The existing development watcher reloads environment settings on restart.
  const now = new Date();
  fs.utimesSync(path.join(backendRoot, "src/server.js"), now, now);
}

if (require.main === module) {
  require("dotenv").config({ path: path.join(backendRoot, ".env"), quiet: true });
  const forwardTo = `http://localhost:${process.env.PORT || 3099}/api/webhooks/stripe`;
  const child = startStripeListener({ secretKey: process.env.STRIPE_SECRET_KEY, forwardTo,
    onReady: secret => { saveWebhookSecret(secret); console.log("Webhook signing secret saved locally; backend watcher reload requested."); },
  });
  for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => { child.kill(); process.exit(0); });
  child.on("exit", code => { process.exitCode = code || 0; });
}

module.exports = { startStripeListener, saveWebhookSecret };
