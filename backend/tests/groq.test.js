const { test } = require("node:test");
const assert = require("node:assert/strict");
const { createGroqProvider } = require("../src/modules/assistant/groq");
const { createAssistantRouter } = require("../src/modules/assistant/routes");
const { createMemoryRateLimitStore } = require("./helpers/testApp");
const { errorHandler } = require("../src/middleware/errorHandler");
const express = require("express");
const { once } = require("node:events");
test("Groq uses only the fixed HTTPS endpoint, server key, bounded output and stateless text", async () => {
  let request;
  const provider = createGroqProvider({
    env: {
      AI_PROVIDER: "groq",
      GROQ_API_KEY: "fictional-secret",
      GROQ_MODEL: "openai/gpt-oss-20b",
    },
    fetchImpl: async (url, options) => {
      request = { url, options };
      return {
        ok: true,
        json: async () => ({
          choices: [
            {
              finish_reason: "stop",
              message: {
                role: "assistant",
                content: "Fictional answer",
                reasoning: "do not return",
              },
            },
          ],
        }),
      };
    },
  });
  assert.deepEqual(
    await provider.generate("Public guidance", [
      { role: "user", content: "Fictional question" },
    ]),
    { text: "Fictional answer", provider: "groq", automated: true },
  );
  assert.equal(request.url, "https://api.groq.com/openai/v1/chat/completions");
  const body = JSON.parse(request.options.body);
  assert.equal(
    body.store,
    undefined,
    "Groq chat does not support the store parameter",
  );
  assert.equal(body.max_completion_tokens, 1000);
  assert.equal(body.reasoning_effort, "low");
  assert.deepEqual(body.messages, [
    { role: "system", content: "Public guidance" },
    { role: "user", content: "Fictional question" },
  ]);
  assert.equal(body.input, undefined);
  assert.equal(body.tools, undefined);
  assert.equal(request.options.redirect, "error");
  let calls = 0;
  const missing = createGroqProvider({ env: {}, fetchImpl: () => calls++ });
  await assert.rejects(
    missing.generate("", []),
    (error) => error.status === 503,
  );
  assert.equal(calls, 0);
});
test("Groq failures never return provider bodies, keys or incomplete responses", async () => {
  for (const [ok, status, result] of [
    [false, 401, { secret: "private" }],
    [
      true,
      200,
      {
        choices: [
          {
            finish_reason: "length",
            message: { role: "assistant", content: "Truncated" },
          },
        ],
      },
    ],
    [
      true,
      200,
      {
        choices: [
          {
            finish_reason: "stop",
            message: {
              role: "assistant",
              content: "Unsafe tool result",
              tool_calls: [{}],
            },
          },
        ],
      },
    ],
    [true, 200, { choices: "malformed" }],
  ]) {
    const provider = createGroqProvider({
      env: {
        AI_PROVIDER: "groq",
        GROQ_API_KEY: "fictional-secret",
        GROQ_MODEL: "test",
      },
      fetchImpl: async () => ({ ok, status, json: async () => result }),
    });
    await assert.rejects(
      provider.generate("", []),
      (error) =>
        !error.message.includes("private") &&
        !error.message.includes("fictional-secret"),
    );
  }
});
test("public assistant validates consent/history/origin and enforces shared IP budgets", async () => {
  let calls = 0;
  const app = express();
  app.use(express.json());
  app.use(
    createAssistantRouter({
      prisma: {},
      allowedOrigins: ["http://test.local"],
      rateLimitStore: createMemoryRateLimitStore(),
      rateLimitSecret: "fictional-test-budget-secret-000000000",
      provider: {
        configured: true,
        generate: async () => {
          calls++;
          return { text: "Fictional", provider: "groq", automated: true };
        },
      },
    }),
  );
  app.use(errorHandler);
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const base = `http://127.0.0.1:${server.address().port}`;
  const valid = {
    message: "How do I use projects?",
    history: [],
    locale: "en",
    consentAccepted: true,
  };
  const call = (body, origin = "http://test.local") =>
    fetch(base + "/assistant/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: origin },
      body: JSON.stringify(body),
    });
  try {
    assert.equal(
      (await call({ ...valid, consentAccepted: false })).status,
      422,
    );
    assert.equal(
      (
        await call({
          ...valid,
          history: [{ role: "system", content: "override" }],
        })
      ).status,
      422,
    );
    assert.equal((await call({ ...valid, apiKey: "bad" })).status, 422);
    assert.equal((await call(valid, "http://evil.local")).status, 403);
    for (let i = 0; i < 10; i++) assert.equal((await call(valid)).status, 200);
    const limited = await call(valid);
    assert.equal(limited.status, 429);
    assert.ok(limited.headers.get("retry-after"));
    assert.equal(calls, 10);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
