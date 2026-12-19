const path = require("node:path");
require("dotenv").config({
  path: path.resolve(__dirname, "../.env"),
  quiet: true,
});
const { createGroqProvider } = require("../src/modules/assistant/groq");
async function main() {
  const provider = createGroqProvider();
  console.log(
    JSON.stringify({
      provider: process.env.AI_PROVIDER === "groq" ? "groq" : "canned",
      configured: provider.configured,
      keyPresent: !!process.env.GROQ_API_KEY,
      modelPresent: !!process.env.GROQ_MODEL,
    }),
  );
  if (!provider.configured) {
    console.error(
      "Set AI_PROVIDER=groq, GROQ_API_KEY and GROQ_MODEL in backend/.env. No request was sent.",
    );
    process.exitCode = 1;
    return;
  }
  if (process.argv.includes("--live")) {
    await provider.generate(
      "Reply briefly to this fictional integration test.",
      [
        {
          role: "user",
          content: "Say hello to a fictional MIU Freelance test user.",
        },
      ],
    );
    console.log(
      "Groq live text request succeeded. No credentials or response content were logged.",
    );
  }
}
main().catch(() => {
  console.error(
    "Groq live check failed. Verify key permissions, credits and the model ID. No secret was logged.",
  );
  process.exitCode = 1;
});
