const { AppError } = require("../../shared/errors");
function createGroqProvider({ env = process.env, fetchImpl = fetch } = {}) {
  const configured =
    env.AI_PROVIDER === "groq" &&
    !!env.GROQ_API_KEY &&
    /^[A-Za-z0-9][A-Za-z0-9._:/-]{0,149}$/.test(env.GROQ_MODEL ?? "") &&
    !env.GROQ_MODEL.startsWith("groq/compound");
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
        response = await fetchImpl(
          "https://api.groq.com/openai/v1/chat/completions",
          {
            method: "POST",
            redirect: "error",
            signal: AbortSignal.timeout(20000),
            headers: {
              Authorization: `Bearer ${env.GROQ_API_KEY}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              model: env.GROQ_MODEL,
              messages: [{ role: "system", content: instructions }, ...input],
              max_completion_tokens: 1000,
              ...(env.GROQ_MODEL.startsWith("openai/gpt-oss-")
                ? { reasoning_effort: "low" }
                : {}),
            }),
          },
        );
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
      const choice = Array.isArray(result?.choices) ? result.choices[0] : null;
      const text =
        typeof choice?.message?.content === "string"
          ? choice.message.content.trim()
          : "";
      if (
        choice?.finish_reason !== "stop" ||
        choice?.message?.role !== "assistant" ||
        choice.message.tool_calls?.length ||
        !text ||
        text.length > 8000
      )
        throw new AppError(
          502,
          "AI_INVALID_RESPONSE",
          "The AI response could not be used.",
        );
      return { text, provider: "groq", automated: true };
    },
  };
}
module.exports = { createGroqProvider };
