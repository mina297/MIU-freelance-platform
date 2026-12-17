import { useLanguage } from "../../i18n/LanguageContext.js";

export default function SessionFeedback({ message, onRetry }) {
  const { t } = useLanguage();
  if (!message) return null;
  return (
    <div
      role="alert"
      className="mx-auto my-3 flex max-w-3xl flex-wrap items-center gap-3 rounded-xl border border-[var(--border-soft)] bg-[var(--theme-surface)] p-4 text-[var(--theme-text)]"
    >
      <p>{t(message)}</p>
      <button
        type="button"
        className="rounded-lg border px-3 py-2 focus-visible:outline-2"
        onClick={onRetry}
      >
        {t("Try again")}
      </button>
    </div>
  );
}
