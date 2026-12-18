// View rules for a catalogue already in one language. Ids and slugs are route keys,
// so search never matches them; null (missing Arabic) sentences are skipped.

/** Articles in `categoryId` ("all" for every category) whose text, tags or tag labels contain `query`. */
export function filterHelpArticles(articles, query = "", categoryId = "all", tagLabel) {
  const needle = String(query ?? "").trim().toLowerCase();
  return articles.filter((article) => {
    if (categoryId !== "all" && article.categoryId !== categoryId) return false;
    if (!needle) return true;
    const tags = article.tags ?? [];
    const labels = typeof tagLabel === "function" ? tags.map(tagLabel) : [];
    return [article.title, article.summary, ...(article.body ?? []), ...tags, ...labels]
      .filter((part) => typeof part === "string")
      .join(" ")
      .toLowerCase()
      .includes(needle);
  });
}

/** Exact slug match, or null (never a fixture article). */
export function findHelpArticleBySlug(articles, slug) {
  if (!Array.isArray(articles) || typeof slug !== "string" || !slug) return null;
  return articles.find((article) => article?.slug === slug) ?? null;
}

/** The category with this id, or null. */
export function findHelpCategoryById(categories, categoryId) {
  if (!Array.isArray(categories) || typeof categoryId !== "string" || !categoryId) return null;
  return categories.find((category) => category?.id === categoryId) ?? null;
}
