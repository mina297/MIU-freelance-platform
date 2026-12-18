// Optional local browser acceptance harness. Never targets the runtime database.
const { assertTestDatabase } = require("./test-database-env");
if (process.env.NODE_ENV !== "test") throw new Error("Use NODE_ENV=test and the isolated local test database.");
assertTestDatabase(process.env.DATABASE_URL);
const fs = require("node:fs/promises");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const express = require("express");
const { PrismaClient } = require("../src/generated/prisma");
const { PrismaPg } = require("@prisma/adapter-pg");
const { createApp } = require("../tests/helpers/testApp");
const { hashPassword } = require("../src/features/auth/passwords");
const root = process.env.TASK5_PREVIEW_DIR;
if (!root || !path.isAbsolute(root)) throw new Error("Set a dedicated TASK5_PREVIEW_DIR.");
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=", "base64");
const manifestPath = path.join(root, "accounts.json");
const objectPath = key => {
  if (!key.split("/").every(part => /^[a-zA-Z0-9_-]+(?:\.[a-zA-Z0-9]+)?$/.test(part))) throw new Error("Unsafe test key.");
  return path.join(root, "objects", ...key.split("/"));
};
async function main() {
  await fs.mkdir(root, { recursive: true });
  let accounts;
  try { accounts = JSON.parse(await fs.readFile(manifestPath, "utf8")); } catch (error) {
    if (error.code !== "ENOENT") throw error;
    accounts = ["STUDENT", "CLIENT"].map(role => ({ id: randomUUID(), role, email: `task5-${randomUUID()}@example.test` }));
    const passwordHash = await hashPassword("FictionalTask5Browser2026!");
    for (const account of accounts) {
      await db.user.create({ data: { ...account, firstName: "Task", lastName: account.role === "STUDENT" ? "Student" : "Client", passwordHash } });
      await db.profile.create({ data: { userId: account.id, data: {
        headline: "Fictional acceptance account", shortBio: "A fictional local profile used only for Task 5 acceptance checks.", about: "Local test profile.", skills: ["Figma"], availability: "Available", rateEGP: 150,
        organizationName: account.role === "CLIENT" ? "Test Organization" : "", preferences: { language: "en", appearance: "light" },
        settings: { account: { username: `test_${account.role.toLowerCase()}`, country: "Egypt", city: "Cairo", phone: "", dateOfBirth: "" } },
      } } });
    }
    await fs.writeFile(manifestPath, JSON.stringify(accounts, null, 2));
  }
  await fs.writeFile(path.join(root, "fixture.png"), PNG);
  const store = { write: async (key, body) => { const filename=objectPath(key); await fs.mkdir(path.dirname(filename), { recursive: true }); await fs.writeFile(filename,body); },
    remove: async key => fs.unlink(objectPath(key)).catch(error => { if (error.code !== "ENOENT") throw error; }) };
  const app = express();
  app.use(async (req, res, next) => {
    if (req.path.startsWith("/api/v1/") && req.method !== "GET") {
      let mode = {};
      try { mode = JSON.parse(await fs.readFile(path.join(root,"network.json"),"utf8")); } catch { /* Normal service. */ }
      if (mode.delayMs) await new Promise(resolve => setTimeout(resolve, Math.min(10000, mode.delayMs)));
      if (mode.fail) return res.status(503).json({ ok:false,errors:{form:"Could not save changes. Please retry."} });
    }
    next();
  });
  app.use(createApp({ getPrisma: () => db, secureCookies:false, allowedOrigins:["http://127.0.0.1:3101","http://localhost:3101"], objectStore:store,readObject:key=>fs.readFile(objectPath(key)) }));
  const dist = path.resolve(__dirname,"../../frontend/dist");
  app.use(express.static(dist)); app.get(/.*/, (req,res) => res.sendFile(path.join(dist,"index.html")));
  const server = app.listen(3101,"127.0.0.1", () => console.log("Task 5 acceptance preview: http://127.0.0.1:3101 (isolated local test database)"));
  const stop = () => server.close(async () => { await db.$disconnect(); process.exit(0); });
  process.on("SIGTERM",stop); process.on("SIGINT",stop);
}
main().catch(async error => { console.error(error.message); await db.$disconnect(); process.exitCode=1; });
