import { useEffect, useState } from "react";
import { useLanguage } from "../../i18n/LanguageContext.js";
import { getHelpArticles } from "./api/getHelpArticles.js";

const loadingHelpState = () => ({ status: "loading", catalogue: null, error: null });

/** True when a settled request must not update the page: it was replaced, or it was cancelled. */
export function isIgnoredHelpResult(active, error) {
  return !active || error?.name === "AbortError";
}

/** Shows loading instead of a catalogue that belongs to a different language. */
export function helpRequestForLanguage(request, language) {
  return request.catalogue && request.catalogue.language !== language ? loadingHelpState() : request;
}

/** The next page state for a settled request, or null when it must be ignored. Never inserts fixtures. */
export function settleHelpArticles(active, result) {
  if (isIgnoredHelpResult(active, result?.error)) return null;
  return result?.error
    ? { status: "error", catalogue: null, error: result.error }
    : { status: "ready", catalogue: result.catalogue, error: null };
}

/**
 * Loads the Help Center catalogue for the selected language. A language change or
 * a retry starts a new request: the previous one is aborted, and until the new one
 * settles the page shows loading (each result is tagged with the request it answers).
 *
 * @returns {{ status: "loading" | "ready" | "error", catalogue: object | null, error: Error | null, retry: () => void }}
 */
export function useHelpArticles() {
  const { language } = useLanguage();
  const [attempt, setAttempt] = useState(0);
  const [settled, setSettled] = useState({ key: null, ...loadingHelpState() });
  const key = `${language}#${attempt}`;

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    const settle = (result) => {
      const next = settleHelpArticles(active, result);
      if (next) setSettled({ key, ...next });
    };
    getHelpArticles({ language, signal: controller.signal }).then(
      (catalogue) => settle({ catalogue }),
      (error) => settle({ error }),
    );
    return () => {
      active = false;
      controller.abort();
    };
  }, [key, language]);

  const { key: settledKey, ...request } = settled;
  return {
    ...(settledKey === key ? helpRequestForLanguage(request, language) : loadingHelpState()),
    retry: () => setAttempt((count) => count + 1),
  };
}
