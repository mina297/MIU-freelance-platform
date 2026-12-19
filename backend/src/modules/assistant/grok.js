const { AppError } = require("../../shared/errors");
function createGrokProvider({ env = process.env, fetchImpl = fetch } = {}) {
  const configured =
    env.AI_PROVIDER === "grok" &&
    !!env.XAI_API_KEY &&
    /^[A-Za-z0-9._:-]{1,100}$/.test(env.XAI_MODEL ?? "");
  return {
    configured,
    async generate(instructions, input) {
      if (!configured)
        throw new AppError(
          503,
          "AI_UNAVAILABLE",
          "The AI provider is not configured.",
        );
      let response;
      try {
        response = await fetchImpl("https://api.grok.com/v1/responses", {
          method: "POST",
          redirect: "error",
          signal: AbortSignal.timeout(20000),
          headers: {
            Authorization: `Bearer ${env.XAI_API_KEY}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model: env.XAI_MODEL,
            input: [{ role: "system", content: instructions }, ...input],
            store: false,
            max_output_tokens: 1000,
          }),
        });
      } catch {
        throw new AppError(
          503,
          "AI_UNAVAILABLE",
          "The AI service is unavailable. Please retry.",
        );
      }
      if (!response.ok)
        throw new AppError(
          response.status === 429 ? 429 : 503,
          "AI_UNAVAILABLE",
          "The AI service is unavailable. Please retry.",
        );
      const result = await response.json().catch(() => null);
      const text = result?.output
        ?.filter((item) => item.type === "message" && item.role === "assistant")
        .flatMap((item) => item.content ?? [])
        .filter(
          (item) =>
            item.type === "output_text" && typeof item.text === "string",
        )
        .map((item) => item.text)
        .join("\n")
        .trim();
      if (result?.status !== "completed" || !text || text.length > 8000)
        throw new AppError(
          502,
          "AI_INVALID_RESPONSE",
          "The AI response could not be used.",
        );
      return { text, provider: "grok", automated: true };
    },
  };
}
module.exports = { createGrokProvider };
