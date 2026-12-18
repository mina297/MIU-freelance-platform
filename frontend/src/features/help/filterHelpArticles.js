/**
 * View rules for a Help Center catalogue that is already in one language.
 * Titles, summaries, and paragraphs stay as the API sent them.
 * A tag token stays on the article. Its display label may also be
 * searched, and that label is not written back onto the token.
 * Fixture articles are not consulted. Slugs and IDs are navigation
 * keys, so search does not match them.
 */

/**
 * Filter articles by category and search text.
 * A blank query keeps every article in the selected category. "all"
 * keeps every category. Matching is case-insensitive. Null sentences
 * are skipped, so a missing Arabic paragraph cannot match an English word.
 * The returned objects are the same article records, not copies.
 *
 * @param {Array<{
 *   id?: string,
 *   slug?: string,
 *   categoryId?: string,
 *   title?: string | null,
 *   summary?: string | null,
 *   body?: Array<string | null>,
 *   tags?: string[],
 * }>} articles Catalogue articles for the current language.
 * @param {string | null} [query] Search text. Blank or null shows the category.
 * @param {string} [categoryId] Category ID, or "all".
 * @param {(tag: string) => string} [tagLabel]
 *   Display label for one API token. Omit it to search tokens only.
 *   The label is not stored on the article.
 * @returns {typeof articles}
 */
export function filterHelpArticles(
  articles,
  query = "",
  categoryId = "all",
  tagLabel,
) {
  // Null and surrounding spaces are an empty search, not the word "null".
  const normalized = String(query ?? "")
    .trim()
    .toLowerCase();

  return articles.filter((article) => {
    // The category is applied first, so a query cannot pull in another category.
    if (categoryId !== "all" && article.categoryId !== categoryId) {
      return false;
    }

    if (!normalized) {
      return true;
    }

    // Slug and id stay out of the haystack. They are route keys, not article copy.
    // The token remains. The label is extra search text and is not saved.
    const tags = article.tags ?? [];
    const labels =
      typeof tagLabel === "function"
        ? tags.map((tag) => tagLabel(tag))
        : [];
    const haystack = [
      article.title,
      article.summary,
      ...(article.body ?? []),
      ...tags,
      ...labels,
    ]
      .filter((part) => typeof part === "string")
      .join(" ")
      .toLowerCase();

    return haystack.includes(normalized);
  });
}

/**
 * Find one article by its public slug.
 * Comparison is exact, including case and spaces. The ID and title are
 * not accepted as substitutes. When two entries share a slug, the first
 * is used. An unknown slug returns null rather than a fixture article.
 *
 * @param {Array<{ slug?: string }> | null | undefined} articles
 * @param {unknown} slug Value from `/help/:articleSlug`.
 * @returns {object | null}
 */
export function findHelpArticleBySlug(articles, slug) {
  if (!Array.isArray(articles) || typeof slug !== "string" || slug === "") {
    return null;
  }

  return articles.find((article) => article?.slug === slug) ?? null;
}

/**
 * Find the category that owns an article.
 * The ID is shared by English and Arabic. A missing category returns
 * null so the article can still render without a fixture label.
 *
 * @param {Array<{ id?: string }> | null | undefined} categories
 * @param {unknown} categoryId Article category ID.
 * @returns {object | null}
 */
export function findHelpCategoryById(categories, categoryId) {
  if (
    !Array.isArray(categories) ||
    typeof categoryId !== "string" ||
    categoryId === ""
  ) {
    return null;
  }

  return categories.find((category) => category?.id === categoryId) ?? null;
}
