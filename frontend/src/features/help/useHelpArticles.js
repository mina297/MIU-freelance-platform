import { useEffect, useState } from "react";
import { useLanguage } from "../../i18n/LanguageContext.js";
import { getHelpArticles } from "./api/getHelpArticles.js";

/**
 * Screen state before a catalogue has arrived.
 * The catalogue is null so the previous language cannot stay on screen.
 *
 * @returns {{
 *   status: "loading",
 *   catalogue: null,
 *   error: null,
 * }}
 */
function loadingHelpState() {
  return {
    status: "loading",
    catalogue: null,
    error: null,
  };
}

/**
 * Decide whether a finished request may update the page.
 * A cleanup or a newer language request sets `active` to false, which
 * drops a stale success and a stale failure. AbortError is cancellation,
 * not a visitor-facing failure. The name is checked so both the client's
 * DOMException and the rejection from fetch are covered.
 *
 * @param {boolean} active True only for the request that is still current.
 * @param {unknown} [error] Rejection from the client, when the request failed.
 * @returns {boolean} True when the result must be discarded.
 */
export function isIgnoredHelpResult(active, error) {
  return !active || error?.name === "AbortError";
}

/**
 * Hide a catalogue that belongs to another language.
 * The language provider re-renders before the effect clears the previous
 * response, so this keeps the old article off the first paint.
 *
 * @param {{
 *   status: "loading" | "ready" | "error",
 *   catalogue: { language?: string } | null,
 *   error: unknown,
 * }} request
 * @param {string} language Language currently selected in the provider.
 * @returns {typeof request}
 */
export function helpRequestForLanguage(request, language) {
  if (request.catalogue && request.catalogue.language !== language) {
    return loadingHelpState();
  }

  return request;
}

/**
 * Turn one settled request into the next screen state.
 * Returns null when a newer request owns the page, so the caller must
 * not call setState. A visible failure stores the error and clears the
 * catalogue. Fixture articles are not inserted here.
 *
 * @param {boolean} active True only for the request that is still current.
 * @param {{
 *   catalogue?: import("./api/getHelpArticles.js").PublicHelpCatalogue,
 *   error?: unknown,
 * }} result Settled client result. A success has `catalogue`. A failure has `error`.
 * @returns {null | {
 *   status: "ready" | "error",
 *   catalogue: import("./api/getHelpArticles.js").PublicHelpCatalogue | null,
 *   error: unknown,
 * }}
 */
export function settleHelpArticles(active, result) {
  if (isIgnoredHelpResult(active, result?.error)) {
    return null;
  }

  if (result?.error) {
    return {
      status: "error",
      catalogue: null,
      error: result.error,
    };
  }

  return {
    status: "ready",
    catalogue: result.catalogue,
    error: null,
  };
}

/**
 * Load the public Help Center catalogue for the language selected
 * by the language provider.
 *
 * A language change or a retry starts a new request and retires the
 * previous one. The AbortSignal stops work that is still on the network.
 * `active` drops a result that already finished, including one that
 * arrives after the component has moved on. The client rejects a
 * response whose language does not match the request, so this hook
 * does not check the language a second time. Failures stay failures:
 * fixture articles are not substituted.
 *
 * @returns {{
 *   status: "loading" | "ready" | "error",
 *   catalogue: import("./api/getHelpArticles.js").PublicHelpCatalogue | null,
 *   error: Error | null,
 *   retry: () => void,
 * }}
 */
export function useHelpArticles() {
  const { language } = useLanguage();
  const [retryCount, setRetryCount] = useState(0);
  const [state, setState] = useState(() => loadingHelpState());

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    // Clear the previous catalogue before the next response arrives.
    // Otherwise English text can remain while Arabic is still loading.
    setState(loadingHelpState());

    // getHelpArticles rejects an unsupported language before fetch.
    // That rejection is a visible error because it is not AbortError.
    getHelpArticles({
      language,
      signal: controller.signal,
    })
      .then((catalogue) => {
        const next = settleHelpArticles(active, { catalogue });

        if (next) {
          setState(next);
        }
      })
      .catch((error) => {
        const next = settleHelpArticles(active, { error });

        if (next) {
          setState(next);
        }
      });

    return () => {
      // Mark the request inactive before aborting. A late resolution is
      // ignored even when its rejection is delivered on a later turn.
      active = false;
      controller.abort();
    };
  }, [language, retryCount]);

  return {
    // Drop a catalogue whose language is no longer selected.
    ...helpRequestForLanguage(state, language),
    retry() {
      // Ask again for the language already selected. The effect clears
      // the catalogue, so a failed retry cannot leave the old list up.
      setRetryCount((count) => count + 1);
    },
  };
}
