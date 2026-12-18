import { useLanguage } from "../../i18n/LanguageContext.js";
import { useMemo, useState } from "react";
import EmptyState from "../../components/feedback/EmptyState.jsx";
import ErrorState from "../../components/feedback/ErrorState.jsx";
import LoadingState from "../../components/feedback/LoadingState.jsx";
import { searchHelpContent } from "../../data/fixtures/help.js";
import FaqAccordion from "./components/FaqAccordion.jsx";
import { filterHelpArticles } from "./filterHelpArticles.js";
import {
  helpArticleEmptyKind,
  helpCountedLabel,
  helpTagLabel,
} from "./helpCopy.js";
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
 * Loading, empty, error, and retry sentences come from the Help Center
 * dictionary. An empty API list, a search with no hits, and a category
 * with no hits use different sentences. The result count is a pluralized
 * dictionary sentence. Tag search includes the display label and leaves
 * the API token unchanged. The screen does not substitute fixture articles.
 *
 * @param {{
 *   onOpenArticle?: (slug: string) => void,
 *   onContactSupport?: () => void,
 *   requestState?: {
 *     status: "loading" | "ready" | "error",
 *     catalogue: import("./api/getHelpArticles.js").PublicHelpCatalogue | null,
 *     error: Error | null,
 *     retry: () => void,
 *   } | null,
 *   initialQuery?: string,
 *   initialCategory?: string,
 * }} props
 *   `requestState` replaces the live request. Tests use it to render a
 *   settled catalogue without a network call. The public page leaves it unset.
 *   `initialQuery` and `initialCategory` are the starting filters.
 */
export default function HelpCenterPage({
  onOpenArticle,
  onContactSupport,
  requestState = null,
  initialQuery = "",
  initialCategory = "all",
}) {
  const { language, t } = useLanguage();
  const liveRequest = useHelpArticles();
  // `error` stays on the request. Its message is English client text, so the
  // dictionary sentence below is what the visitor reads.
  const { status, catalogue, retry } = requestState ?? liveRequest;

  const [query, setQuery] = useState(initialQuery);

  // Category IDs are the same in both languages, so the selection survives a language change.
  const [activeCategory, setActiveCategory] = useState(initialCategory);

  // Search the loaded catalogue only. searchHelpContent is for FAQs, not articles.
  const articles = useMemo(() => {
    if (status !== "ready" || !catalogue) {
      return [];
    }

    // The label is searched beside the token. helpTagLabel does not rewrite tags.
    return filterHelpArticles(
      catalogue.articles,
      query,
      activeCategory,
      (tag) => helpTagLabel(tag, t),
    );
  }, [catalogue, status, query, activeCategory, t]);

  // FAQ search still translates fixture questions. Article text is not included.
  const faqs = useMemo(() => {
    const matches = searchHelpContent(query, t).faqs;

    if (activeCategory === "all") {
      return matches;
    }

    return matches.filter((faq) => faq.categoryId === activeCategory);
  }, [query, t, activeCategory]);

  const catalogueArticles = catalogue?.articles ?? [];
  const emptyKind =
    status === "ready" && articles.length === 0
      ? helpArticleEmptyKind({
          catalogueCount: catalogueArticles.length,
          query,
          categoryId: activeCategory,
        })
      : null;

  // A search miss can also have a category selected. Clearing both
  // returns the visitor to the full loaded catalogue.
  function clearArticleFilters() {
    setQuery("");
    setActiveCategory("all");
  }

  // A blank query is not a search. The phrases are pluralized, then placed
  // in one dictionary sentence. Arabic phrases are a draft.
  const summaryQuery = query.trim();
  const articleLabel = helpCountedLabel(language, "article", articles.length);
  const faqLabel = helpCountedLabel(language, "faq", faqs.length);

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

          {/* Dictionary chrome. The client error text stays English, so it is not shown in place of this sentence. */}
          {status === "loading" ? (
            <LoadingState message={t("Loading help articles…")} />
          ) : null}

          {status === "error" ? (
            <ErrorState
              title={t("Help articles could not be loaded.")}
              description=""
              onRetry={retry}
              retryLabel={t("Try again")}
              announce
              headingLevel={3}
            />
          ) : null}

          {emptyKind ? (
            <EmptyState
              headingLevel={3}
              description=""
              title={
                emptyKind === "catalogue"
                  ? t("No help articles are available.")
                  : emptyKind === "search"
                    ? t("No articles match “{query}”.", {
                        query: query.trim(),
                      })
                    : t("No articles in this category.")
              }
              onAction={
                emptyKind === "catalogue" ? undefined : clearArticleFilters
              }
              actionLabel={t("Clear filters")}
            />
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
          <p
            className="text-xs text-ink-secondary"
            dir={catalogue?.direction}
          >
            {summaryQuery
              ? t("Showing {articles} and {faqs} for “{query}”.", {
                  articles: articleLabel,
                  faqs: faqLabel,
                  query: summaryQuery,
                })
              : t("Showing {articles} and {faqs}.", {
                  articles: articleLabel,
                  faqs: faqLabel,
                })}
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
