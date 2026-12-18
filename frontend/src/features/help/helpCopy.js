/**
 * Help Center presentation choices that are not article text.
 * Titles, summaries, and paragraphs stay on the API response.
 * These helpers choose a dictionary sentence, a tag label, or a
 * pluralized count. Arabic wording here is the same unapproved draft
 * as helpMessages.js. It does not mark Arabic articles as approved.
 */

import { localeFor } from "../../i18n/locale.js";

const PLURAL_CATEGORIES = ["zero", "one", "two", "few", "many", "other"];

/**
 * Arabic plural forms, in PluralRules order.
 * zero, one, two, few, many, other.
 * Masculine nouns take "واحد", matching the shared count helper's
 * non-service forms. The words are a draft, not an approved translation.
 */
const COUNTED_FORMS = {
  article: ["مقالات", "مقال", "مقالان", "مقالات", "مقالًا", "مقال"],
  faq: [
    "أسئلة شائعة",
    "سؤال شائع",
    "سؤالان شائعان",
    "أسئلة شائعة",
    "سؤالًا شائعًا",
    "سؤال شائع",
  ],
};

const ENGLISH_FORMS = {
  article: { one: "article", other: "articles" },
  faq: { one: "FAQ", other: "FAQs" },
};

/**
 * Why a ready catalogue is showing no articles.
 * An empty API list is `catalogue`, including when a query is typed,
 * because there is nothing to search. A query against a non-empty list
 * is `search`. A blank query inside one category is `category`.
 *
 * @param {{
 *   catalogueCount: number,
 *   query?: string | null,
 *   categoryId?: string,
 * }} selection
 * @returns {"catalogue" | "search" | "category"}
 */
export function helpArticleEmptyKind({
  catalogueCount,
  query = "",
  categoryId = "all",
}) {
  if (catalogueCount === 0) {
    return "catalogue";
  }

  // A typed query is a search miss even when a category is also selected.
  if (String(query ?? "").trim() !== "") {
    return "search";
  }

  if (categoryId !== "all") {
    return "category";
  }

  return "catalogue";
}

/**
 * Visible label for one API tag token.
 * The token is not rewritten and remains the list key. The dictionary
 * supplies the label. A token with no entry stays visible as the token.
 *
 * @param {unknown} tag Token from the public article, such as "payments".
 * @param {(key: string, values?: object) => string} translateText Language provider t().
 * @returns {string}
 */
export function helpTagLabel(tag, translateText) {
  if (typeof tag !== "string" || tag.trim() === "") {
    return "";
  }

  const label = translateText(tag);

  if (typeof label !== "string" || label.trim() === "") {
    return tag;
  }

  return label;
}

/**
 * Pluralized article or FAQ count for the result line.
 * English uses one and other. Arabic uses the six ar-EG categories
 * and Eastern Arabic digits. The returned phrase is inserted into a
 * dictionary sentence. It is not itself a second translation of the article.
 *
 * @param {string} language Provider language, "en" or "ar".
 * @param {"article" | "faq"} kind Which noun to count.
 * @param {number} count Visible result count. Zero is a real count.
 * @returns {string}
 */
export function helpCountedLabel(language, kind, count) {
  const forms = COUNTED_FORMS[kind];
  const english = ENGLISH_FORMS[kind];
  const number = new Intl.NumberFormat(localeFor(language)).format(count);

  if (language !== "ar" || !forms) {
    const label = count === 1 ? english.one : english.other;

    return `${number} ${label}`;
  }

  const category = new Intl.PluralRules("ar-EG").select(count);
  const form = forms[PLURAL_CATEGORIES.indexOf(category)];

  if (category === "zero") {
    return `لا توجد ${form}`;
  }

  if (category === "one") {
    return `${form} واحد`;
  }

  if (category === "two") {
    return form;
  }

  return `${number} ${form}`;
}
