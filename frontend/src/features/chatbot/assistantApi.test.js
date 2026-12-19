import test from "node:test";
import assert from "node:assert/strict";
import { createAssistantApi } from "./assistantApi.js";
test("Grok frontend uses only own backend, explicit consent, original text and cookie sessions", async () => {
  const calls = [];
  const api = createAssistantApi({
    fetchImpl: async (url, init) => {
      calls.push({ url, init });
      return {
        ok: true,
        json: async () => ({
          data: { text: "Fictional reply", provider: "grok", automated: true },
        }),
      };
    },
  });
  const body = {
    message: "Fictional <script>text</script>",
    history: [],
    locale: "ar",
    consentAccepted: true,
  };
  assert.equal((await api.chat(body)).ok, true);
  assert.equal(calls[0].url, "/api/v1/assistant/chat");
  assert.deepEqual(JSON.parse(calls[0].init.body), body);
  assert.equal(calls[0].init.credentials, "same-origin");
  assert.equal(calls[0].init.headers.Authorization, undefined);
  await api.translate("order-id", "message-id", "ar");
  assert.deepEqual(JSON.parse(calls[1].init.body), {
    targetLanguage: "ar",
    consentAccepted: true,
  });
});
test("unavailable/malformed replies and timeouts remain recoverable without exposing provider errors", async () => {
  const api = createAssistantApi({
    fetchImpl: async () => ({
      ok: false,
      status: 503,
      json: async () => ({ error: { message: "provider secret" } }),
    }),
  });
  const result = await api.chat({});
  assert.equal(result.ok, false);
  assert.ok(!JSON.stringify(result).includes("provider secret"));
  const malformed = createAssistantApi({
    fetchImpl: async () => ({
      ok: true,
      status: 200,
      json: async () => ({ data: { text: "Fake" } }),
    }),
  });
  assert.equal((await malformed.chat({})).ok, false);
  const timeout = createAssistantApi({
    timeoutMs: 5,
    fetchImpl: (url, init) =>
      new Promise((resolve, reject) =>
        init.signal.addEventListener("abort", () =>
          reject(new Error("aborted")),
        ),
      ),
  });
  assert.equal((await timeout.chat({})).ok, false);
});
