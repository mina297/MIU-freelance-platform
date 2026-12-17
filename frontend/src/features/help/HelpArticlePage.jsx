import { useLanguage } from "../../i18n/LanguageContext.js";
import {
  findHelpArticleBySlug,
  findHelpCategoryById,
} from "./filterHelpArticles.js";
import { useHelpArticles } from "./useHelpArticles.js";

/**
 * Help article detail.
 * Expected route: `/help/:articleSlug`
 *
 * The article is taken from the same public catalogue as the Help Center
 * list. Title, summary, body, and category label are API text for the
 * current language. Tag tokens are shown unchanged. Arabic tag labels
 * are deferred. A missing article is reported only after the catalogue
 * has loaded, so a language change is not mistaken for an unknown slug.
 * Changing the slug does not start another request: the catalogue is the
 * full list for the current language.
 *
 * Loading, error, and retry sentences are dictionary keys. Their Arabic
 * copy is deferred.
 *
 * @param {{
 *   articleSlug: string,
 *   onBack?: () => void,
 *   onContactSupport?: () => void,
 * }} props
 */
export default function HelpArticlePage({
  articleSlug,
  onBack,
  onContactSupport,
}) {
  const { t } = useLanguage();
  const { status, catalogue, error, retry } = useHelpArticles();

  // Wait until this language's catalogue is ready. Slug matching is exact.
  const article =
    status === "ready" && catalogue
      ? findHelpArticleBySlug(catalogue.articles, articleSlug)
      : null;
  const category = article
    ? findHelpCategoryById(catalogue.categories, article.categoryId)
    : null;

  // Loading and error run before the not-found state. An in-flight
  // language change must not say the slug is missing.
  if (status === "loading") {
    return (
      <div className="w-full bg-surface-page px-5 py-8 md:px-[120px]">
        <p
          role="status"
          className="rounded-panel border border-border-soft bg-[var(--theme-surface,#fff)] p-8 text-sm text-ink-secondary"
        >
          {t("Loading help articles…")}
        </p>
      </div>
    );
  }

  if (status === "error") {
    return (
      <div className="w-full bg-surface-page px-5 py-8 md:px-[120px]">
        <div
          role="alert"
          className="rounded-panel border border-border-soft bg-[var(--theme-surface,#fff)] p-8 text-center"
        >
          <p className="text-sm text-ink-secondary">
            {error?.message || t("Help articles could not be loaded.")}
          </p>
          <button
            type="button"
            onClick={retry}
            className="mt-4 text-sm font-semibold text-[var(--theme-accent,var(--color-miu-red))]"
          >
            {t("Try again")}
          </button>
        </div>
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
            {t("No help article matches")}{" "}
            <span className="font-medium">{articleSlug}</span>.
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
            {/* A missing translation is null. Show the slug, not an English fixture title. */}
            {article.title ?? article.slug}
          </h1>
          {article.summary ? (
            <p className="text-[15px] text-ink-secondary">{article.summary}</p>
          ) : null}
        </header>

        <div className="space-y-4 rounded-panel border border-border-soft bg-[var(--theme-surface,#fff)] p-5 shadow-[var(--shadow-panel)] sm:p-6">
          {/* Null paragraphs are omitted. The original index stays in the key because a missing sentence must not shift the remaining paragraphs. */}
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

        {/* Tokens are rendered as returned. Arabic tag labels are deferred, so these are not passed through t(). */}
        {article.tags?.length ? (
          <ul className="flex flex-wrap gap-2">
            {article.tags.map((tag) => (
              <li
                key={tag}
                className="rounded-full bg-surface-muted px-3 py-1 text-xs font-medium text-miu-black"
              >
                {tag}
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
