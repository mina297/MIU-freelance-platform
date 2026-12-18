// Help Center wording that is not article text. The Arabic forms are the same
// unapproved draft as helpMessages.js.
import { localeFor } from "../../i18n/locale.js";

const PLURAL_CATEGORIES = ["zero", "one", "two", "few", "many", "other"];

// Arabic forms in PluralRules order (zero, one, two, few, many, other).
const ARABIC_FORMS = {
  article: ["مقالات", "مقال", "مقالان", "مقالات", "مقالًا", "مقال"],
  faq: ["أسئلة شائعة", "سؤال شائع", "سؤالان شائعان", "أسئلة شائعة", "سؤالًا شائعًا", "سؤال شائع"],
};
const ENGLISH_FORMS = { article: { one: "article", other: "articles" }, faq: { one: "FAQ", other: "FAQs" } };

/** Why a ready catalogue shows no articles: an empty catalogue, a search miss, or an empty category. */
export function helpArticleEmptyKind({ catalogueCount, query = "", categoryId = "all" }) {
  if (catalogueCount === 0) return "catalogue";
  if (String(query ?? "").trim() !== "") return "search";
  return categoryId !== "all" ? "category" : "catalogue";
}

/** Display label for a tag token; the token itself when the dictionary has no entry. */
export function helpTagLabel(tag, translateText) {
  if (typeof tag !== "string" || !tag.trim()) return "";
  const label = translateText(tag);
  return typeof label === "string" && label.trim() ? label : tag;
}

/** "3 articles" / Arabic plural forms with Arabic-Indic digits. */
export function helpCountedLabel(language, kind, count) {
  const number = new Intl.NumberFormat(localeFor(language)).format(count);
  const forms = ARABIC_FORMS[kind];
  if (language !== "ar" || !forms) return `${number} ${count === 1 ? ENGLISH_FORMS[kind].one : ENGLISH_FORMS[kind].other}`;
  const category = new Intl.PluralRules("ar-EG").select(count);
  const form = forms[PLURAL_CATEGORIES.indexOf(category)];
  if (category === "zero") return `لا توجد ${form}`;
  if (category === "one") return `${form} واحد`;
  if (category === "two") return form;
  return `${number} ${form}`;
}
