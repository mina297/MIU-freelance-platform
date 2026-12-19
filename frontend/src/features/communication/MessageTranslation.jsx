import { useEffect, useRef, useState } from "react";
import { useLanguage } from "../../i18n/LanguageContext.js";
import Button from "../../components/ui/Button.jsx";
import { assistantApi } from "../chatbot/assistantApi.js";
export default function MessageTranslation({ orderId, messageId }) {
  const { t, language } = useLanguage();
  const [state, setState] = useState({ phase: "idle", text: "" });
  const pending = useRef(null);
  useEffect(() => () => pending.current?.abort(), []);
  async function translate() {
    if (pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    setState({ phase: "loading", text: "" });
    const result = await assistantApi.translate(
      orderId,
      messageId,
      language === "ar" ? "ar" : "en",
      controller.signal,
    );
    if (controller.signal.aborted) return;
    pending.current = null;
    setState(
      result.ok
        ? { phase: "ready", text: result.data.data.text, language }
        : { phase: "error", text: "", error: result.error },
    );
  }
  return (
    <div>
      <p>
        {t(
          "Translation sends this message text to xAI/Grok. The original stays above.",
        )}
      </p>
      <Button
        variant="ghost"
        onClick={() => void translate()}
        loading={state.phase === "loading"}
      >
        {t("Translate with Grok")}
      </Button>
      {state.phase === "error" && <p role="alert">{t(state.error)}</p>}
      {state.phase === "ready" && (
        <blockquote
          className="order-workspace__text"
          dir={state.language === "ar" ? "rtl" : "ltr"}
        >
          <strong>{t("AI translation · Check the original")}</strong>
          <p>{state.text}</p>
        </blockquote>
      )}
    </div>
  );
}
