import { useLanguage } from "../../i18n/LanguageContext.js";
import ErrorState from "../../components/feedback/ErrorState.jsx";
import LoadingState from "../../components/feedback/LoadingState.jsx";
import { findHelpArticleBySlug, findHelpCategoryById } from "./filterHelpArticles.js";
import { helpTagLabel } from "./helpCopy.js";
import { useHelpArticles } from "./useHelpArticles.js";

/**
 * Help article (`/help/:articleSlug`), read from the same localized catalogue as
 * the list. "Not found" is shown only once the catalogue is ready, so a language
 * switch in flight is never reported as an unknown slug. No fixture fallback.
 */
export default function HelpArticlePage({
  articleSlug,
  onBack,
  onContactSupport,
  requestState = null,
}) {
  const { t } = useLanguage();
  const liveRequest = useHelpArticles();
  const { status, catalogue, retry } = requestState ?? liveRequest;

  const article = status === "ready" && catalogue ? findHelpArticleBySlug(catalogue.articles, articleSlug) : null;
  const category = article ? findHelpCategoryById(catalogue.categories, article.categoryId) : null;

  if (status === "loading") {
    return (
      <div className="w-full bg-surface-page px-5 py-8 md:px-[120px]">
        <LoadingState message={t("Loading help articles…")} />
      </div>
    );
  }

  if (status === "error") {
    return (
      <div className="w-full bg-surface-page px-5 py-8 md:px-[120px]">
        <ErrorState
          title={t("Help articles could not be loaded.")}
          description=""
          onRetry={retry}
          retryLabel={t("Try again")}
          announce
        />
      </div>
    );
  }

  if (!article) {
    return (
      <div className="w-full bg-surface-page px-5 py-8 md:px-[120px]">
        <div
          className="rounded-panel border border-border-soft bg-[var(--theme-surface,#fff)] p-8 text-center"
          role="alert"
        >
          <h1 className="text-xl font-semibold text-miu-black">
            {t("Article not found")}
          </h1>
          <p className="mt-2 text-sm text-ink-secondary">
            {t("No help article matches {slug}.", { slug: articleSlug })}
          </p>
          {onBack ? (
            <button
              type="button"
              onClick={onBack}
              className="mt-4 text-sm font-semibold text-[var(--theme-accent,var(--color-miu-red))]"
            >
              {t("← Back to Help Center")}
            </button>
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <div className="w-full bg-surface-page">
      <article
        className="mx-auto flex w-full max-w-[720px] flex-col gap-6 px-5 py-8 sm:px-8 md:px-[120px] md:py-12"
        dir={catalogue.direction}
      >
        {onBack ? (
          <button
            type="button"
            onClick={onBack}
            className="self-start text-sm font-semibold text-[var(--theme-accent,var(--color-miu-red))]"
          >
            {t("← Back to Help Center")}
          </button>
        ) : null}

        <header className="space-y-2">
          {category?.label ? (
            <p className="text-xs font-semibold uppercase tracking-wide text-[var(--theme-accent,var(--color-miu-red))]">
              {category.label}
            </p>
          ) : null}
          <h1 className="text-3xl font-bold text-miu-black">
            {article.title ?? article.slug}
          </h1>
          {article.summary ? (
            <p className="text-[15px] text-ink-secondary">{article.summary}</p>
          ) : null}
        </header>

        <div className="space-y-4 rounded-panel border border-border-soft bg-[var(--theme-surface,#fff)] p-5 shadow-[var(--shadow-panel)] sm:p-6">
          {/* Missing (null) paragraphs are skipped; keys keep the original index. */}
          {article.body.map((paragraph, index) =>
            paragraph ? (
              <p
                key={`${article.id}-${index}`}
                className="text-[15px] leading-relaxed text-ink-secondary"
              >
                {paragraph}
              </p>
            ) : null,
          )}
        </div>

        {article.tags?.length ? (
          <ul className="flex flex-wrap gap-2">
            {article.tags.map((tag) => (
              <li
                key={tag}
                data-tag={tag}
                className="rounded-full bg-surface-muted px-3 py-1 text-xs font-medium text-miu-black"
              >
                {helpTagLabel(tag, t)}
              </li>
            ))}
          </ul>
        ) : null}

        <div className="rounded-lg bg-miu-red-tint px-4 py-3 text-sm text-miu-black">
          {t("Still need help?")}{" "}
          <button
            type="button"
            className="font-semibold text-[var(--theme-accent,var(--color-miu-red))] underline-offset-2 hover:underline"
            onClick={
              onContactSupport ??
              (() =>
                window.alert(
                  "Open /support/contact from the Member 5 preview or Member 1 router.",
                ))
            }
          >
            {t("Contact support")}
          </button>
        </div>
      </article>
    </div>
  );
}
