export function createAssistantApi({ fetchImpl, timeoutMs = 23000 } = {}) {
  async function request(path, body, signal) {
    const controller = new AbortController();
    const abort = () => controller.abort();
    signal?.addEventListener("abort", abort, { once: true });
    if (signal?.aborted) controller.abort();
    const timer = setTimeout(abort, timeoutMs);
    try {
      const response = await (fetchImpl ?? fetch)(`/api/v1${path}`, {
        method: body ? "POST" : "GET",
        credentials: "same-origin",
        cache: "no-store",
        signal: controller.signal,
        headers: {
          Accept: "application/json",
          ...(body ? { "Content-Type": "application/json" } : {}),
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      const data = await response.json().catch(() => null);
      if (
        response.ok &&
        (body
          ? typeof data?.data?.text === "string" &&
            data.data.provider === "grok"
          : typeof data?.available === "boolean")
      )
        return { ok: true, data };
      return {
        ok: false,
        status: response.status,
        error:
          response.status === 429
            ? "Too many AI requests. Please wait and try again."
            : "Grok is unavailable. Your text is preserved; try again or contact support.",
      };
    } catch {
      return {
        ok: false,
        error:
          "Grok is unavailable. Your text is preserved; try again or contact support.",
      };
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener("abort", abort);
    }
  }
  return {
    config: (signal) => request("/assistant/config", null, signal),
    chat: (body, signal) => request("/assistant/chat", body, signal),
    translate: (orderId, messageId, targetLanguage, signal) =>
      request(
        `/orders/${encodeURIComponent(orderId)}/messages/${encodeURIComponent(messageId)}/translation`,
        { targetLanguage, consentAccepted: true },
        signal,
      ),
  };
}
export const assistantApi = createAssistantApi();
