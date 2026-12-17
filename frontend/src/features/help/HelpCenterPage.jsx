import { useLanguage } from "../../i18n/LanguageContext.js";
import { useMemo, useState } from "react";
import { searchHelpContent } from "../../data/fixtures/help.js";
import FaqAccordion from "./components/FaqAccordion.jsx";
import { filterHelpArticles } from "./filterHelpArticles.js";
import { useHelpArticles } from "./useHelpArticles.js";

/**
 * Help Center with search, FAQ accordion, and article links.
 * Expected route: `/help`
 *
 * Articles and categories come from GET /api/v1/help/articles for the
 * language selected in the language provider. That text is already
 * localized, so titles, summaries, and category labels are not passed
 * through t(). FAQ entries remain the Phase 1 fixtures and still use t().
 *
 * Loading, empty, error, and retry sentences are dictionary keys. Their
 * Arabic copy is deferred. Until those entries exist, t() shows the
 * English sentence.
 *
 * @param {{
 *   onOpenArticle?: (slug: string) => void,
 *   onContactSupport?: () => void,
 * }} props
 */
export default function HelpCenterPage({ onOpenArticle, onContactSupport }) {
  const { t } = useLanguage();
  const { status, catalogue, error, retry } = useHelpArticles();

  const [query, setQuery] = useState("");

  // Category IDs are the same in both languages, so the selection survives a language change.
  const [activeCategory, setActiveCategory] = useState("all");

  // Search the loaded catalogue only. searchHelpContent is for FAQs, not articles.
  const articles = useMemo(() => {
    if (status !== "ready" || !catalogue) {
      return [];
    }

    return filterHelpArticles(catalogue.articles, query, activeCategory);
  }, [catalogue, status, query, activeCategory]);

  // FAQ search still translates fixture questions. Article text is not included.
  const faqs = useMemo(() => {
    const matches = searchHelpContent(query, t).faqs;

    if (activeCategory === "all") {
      return matches;
    }

    return matches.filter((faq) => faq.categoryId === activeCategory);
  }, [query, t, activeCategory]);

  const catalogueArticles = catalogue?.articles ?? [];
  const searchIsBlank = query.trim() === "";

  return (
    <div className="w-full bg-surface-page">
      <div className="mx-auto flex w-full max-w-[960px] flex-col gap-8 px-5 py-8 sm:px-8 md:px-[120px] md:py-12">
        <header className="premium-help-header space-y-3">
          <h1 className="text-3xl font-bold text-miu-black">
            {t("Help Center")}
          </h1>
          <p className="max-w-2xl text-[15px] text-ink-secondary">
            {t(
              "Guides and FAQs for profiles, reviews, and campus support. Phase 1 content is fictional and for demonstration.",
            )}
          </p>
          <label className="block">
            <span className="sr-only">{t("Search help articles")}</span>
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={t("Search articles and FAQs…")}
              className="h-12 w-full rounded-full border border-border-soft bg-[var(--theme-surface,#fff)] px-5 text-sm shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-miu-red"
            />
          </label>
        </header>

        <div className="flex flex-wrap gap-2">
          <CategoryChip
            active={activeCategory === "all"}
            onClick={() => setActiveCategory("all")}
            label={t("All")}
          />
          {/* Chips follow the loaded catalogue, so the previous language's labels are not kept while a request is in flight. */}
          {status === "ready" && catalogue
            ? catalogue.categories.map((category) => (
                <CategoryChip
                  key={category.id}
                  active={activeCategory === category.id}
                  onClick={() => setActiveCategory(category.id)}
                  label={category.label ?? category.id}
                />
              ))
            : null}
        </div>

        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-semibold text-miu-black">
              {t("Articles")}
            </h2>
            <button
              type="button"
              onClick={
                onContactSupport ??
                (() =>
                  window.alert(
                    "Open /support/contact — wire this callback from the preview or Member 1 router.",
                  ))
              }
              className="text-sm font-semibold text-[var(--theme-accent,var(--color-miu-red))]"
            >
              {t("Contact support")}
            </button>
          </div>

          {/* Loading, the request error, and Try again stay on the dictionary until Arabic copy is added. */}
          {status === "loading" ? (
            <p
              role="status"
              className="rounded-panel border border-dashed border-border-soft bg-[var(--theme-surface,#fff)] p-6 text-sm text-ink-secondary"
            >
              {t("Loading help articles…")}
            </p>
          ) : null}

          {status === "error" ? (
            <div
              role="alert"
              className="rounded-panel border border-dashed border-border-soft bg-[var(--theme-surface,#fff)] p-6 text-sm text-ink-secondary"
            >
              <p>
                {error?.message ||
                  t("Help articles could not be loaded.")}
              </p>
              <button
                type="button"
                onClick={retry}
                className="mt-3 text-sm font-semibold text-[var(--theme-accent,var(--color-miu-red))]"
              >
                {t("Try again")}
              </button>
            </div>
          ) : null}

          {status === "ready" && articles.length === 0 ? (
            <p className="rounded-panel border border-dashed border-border-soft bg-[var(--theme-surface,#fff)] p-6 text-sm text-ink-secondary">
              {/* An empty catalogue is not the same as a search that missed. A category with no hits still uses the existing match sentence. */}
              {searchIsBlank && catalogueArticles.length === 0
                ? t("No help articles are available.")
                : `${t("No articles match “")}${query}”.`}
            </p>
          ) : null}

          {status === "ready" && catalogue && articles.length > 0 ? (
            <ul
              className="grid gap-4 sm:grid-cols-2"
              dir={catalogue.direction}
            >
              {articles.map((article) => (
                <li key={article.id}>
                  <button
                    type="button"
                    onClick={() => onOpenArticle?.(article.slug)}
                    className="flex h-full w-full flex-col rounded-panel border border-border-soft bg-[var(--theme-surface,#fff)] p-5 text-start shadow-[var(--shadow-panel)] hover:border-miu-red/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-miu-red"
                  >
                    <h3 className="text-base font-semibold text-miu-black">
                      {/* A missing translation is null. Show the slug, not an English fixture title. */}
                      {article.title ?? article.slug}
                    </h3>
                    {article.summary ? (
                      <p className="mt-2 flex-1 text-sm text-ink-secondary">
                        {article.summary}
                      </p>
                    ) : null}
                    <span className="mt-3 text-sm font-semibold text-[var(--theme-accent,var(--color-miu-red))]">
                      {t("Read article →")}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </section>

        <section className="space-y-4">
          <h2 className="text-xl font-semibold text-miu-black">{t("FAQs")}</h2>
          <FaqAccordion items={faqs} />
        </section>

        {status === "ready" ? (
          <p className="text-xs text-ink-secondary">
            {`Showing ${articles.length} article${
              articles.length === 1 ? "" : "s"
            } and ${faqs.length} FAQ${faqs.length === 1 ? "" : "s"}${
              query ? ` for “${query}”` : ""
            }.`}
          </p>
        ) : null}
      </div>
    </div>
  );
}

/**
 * Category filter chip.
 * `label` is the final visible text. API labels are already localized.
 *
 * @param {{
 *   label: string,
 *   active: boolean,
 *   onClick: () => void,
 * }} props
 */
function CategoryChip({ label, active, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-full px-4 py-2 text-sm font-medium ${
        active
          ? "bg-miu-red text-white"
          : "bg-[var(--theme-surface,#fff)] text-ink-secondary ring-1 ring-[color:var(--theme-border,#e5e7eb)] hover:text-miu-black"
      }`}
    >
      {label}
    </button>
  );
}
