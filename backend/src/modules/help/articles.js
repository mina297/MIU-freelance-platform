/**
 * Approved Help Center articles for Member 4 (M4-01, Stage 1).
 *
 * The five articles, their slugs, categories, tags, and English wording come
 * from frontend/src/data/fixtures/help.js. Arabic title, summary, and body
 * text comes from the matching drafts in frontend/src/i18n/helpMessages.js.
 *
 * Each article has one ID. English and Arabic are fields on that same record,
 * so the ID does not change with language. These records are static. They are
 * not loaded from PostgreSQL, and this module does not register an HTTP route.
 *
 * FAQs remain in the Phase 1 fixture. Support tickets are outside this catalogue.
 */

const { localizedText } = require("./contentStatus");

/**
 * Stable IDs in the same order as the Phase 1 article list.
 * The ID lives beside the localized fields, so English and Arabic cannot
 * diverge onto two records. Slugs stay the public /help/:articleSlug keys.
 */
const HELP_ARTICLE_IDS = Object.freeze([
  "help_article_create_profile",
  "help_article_reviews",
  "help_article_egp_payments",
  "help_article_contact_support",
  "help_article_post_project",
]);

/**
 * Display labels for the existing tag tokens.
 * The token itself is unchanged and remains the article's tag value.
 * Arabic labels are the drafts already used by t(tag) in the Help Center.
 */
const HELP_TAG_LABELS = Object.freeze({
  profile: localizedText("profile", "ملف شخصي"),
  students: localizedText("students", "طلاب"),
  clients: localizedText("clients", "عملاء"),
  reviews: localizedText("reviews", "تقييمات"),
  ratings: localizedText("ratings", "التقييمات"),
  payments: localizedText("payments", "المدفوعات"),
  egp: localizedText("egp", "جنيه مصري"),
  support: localizedText("support", "الدعم"),
  help: localizedText("help", "المساعدة"),
  projects: localizedText("projects", "مشاريع"),
});

/**
 * Approved articles in fixture order. Each localized field uses the English
 * source sentence and the Arabic draft that already translates that sentence.
 */
const HELP_ARTICLES = Object.freeze([
  Object.freeze({
    id: "help_article_create_profile",
    slug: "create-your-profile",
    categoryId: "getting-started",
    title: localizedText(
      "Create and complete your profile",
      "أنشئ ملفك الشخصي وأكمله",
    ),
    summary: localizedText(
      "Add a photo, bio, skills, and links so clients can understand your work.",
      "أضف صورة ونبذة ومهارات وروابط ليتعرّف العملاء على عملك.",
    ),
    body: Object.freeze([
      localizedText(
        "Your public profile is how clients discover your skills. Keep your biography short, list concrete skills, and link only to portfolios you control.",
        "ملفك العام وسيلة لاكتشاف العملاء لمهاراتك. اجعل النبذة مختصرة، واذكر مهارات محددة، واربط فقط بمعارض أعمال تملكها.",
      ),
      localizedText(
        "Phase 1 uses fictional demo data. Saving profile edits in this preview updates local browser state only — it is not a production account system.",
        "تستخدم المرحلة الأولى بيانات تجريبية افتراضية. حفظ تعديلات الملف في المعاينة يحدّث حالة المتصفح المحلية فقط، وليس نظام حسابات إنتاجيًا.",
      ),
      localizedText(
        "Students and clients have separate workflows. Use the role that matches how you participate on the platform.",
        "للطلاب والعملاء مسارات منفصلة. استخدم الدور الذي يوافق مشاركتك في المنصة.",
      ),
    ]),
    tags: Object.freeze(["profile", "students", "clients"]),
  }),

  Object.freeze({
    id: "help_article_reviews",
    slug: "how-reviews-work",
    categoryId: "reviews-profiles",
    title: localizedText(
      "How reviews and ratings work",
      "كيف تعمل التقييمات",
    ),
    summary: localizedText(
      "Clients can leave a review after a completed order. Ratings use a 1–5 star scale.",
      "يمكن للعملاء إضافة تقييم بعد إكمال الطلب، من نجمة إلى خمس نجوم.",
    ),
    body: Object.freeze([
      localizedText(
        "Reviews become available only for fictional completed orders in Phase 1 demos.",
        "تتاح التقييمات للطلبات الافتراضية المكتملة فقط في تجارب المرحلة الأولى.",
      ),
      localizedText(
        "A rating summary shows the average and a star breakdown on student profiles.",
        "يعرض ملخص التقييم المتوسط وتوزيع النجوم على ملفات الطلاب.",
      ),
      localizedText(
        "Submitted reviews in this frontend are simulated and stored in local session state for the demo.",
        "التقييمات المقدمة في هذه الواجهة تجريبية وتُحفظ في حالة الجلسة المحلية.",
      ),
    ]),
    tags: Object.freeze(["reviews", "ratings"]),
  }),

  Object.freeze({
    id: "help_article_egp_payments",
    slug: "egp-payments-overview",
    categoryId: "payments",
    title: localizedText(
      "Payments are in EGP only",
      "المدفوعات بالجنيه المصري فقط",
    ),
    summary: localizedText(
      "All prices and milestones on the platform use Egyptian pounds (EGP).",
      "جميع الأسعار والمراحل المالية في المنصة بالجنيه المصري.",
    ),
    body: Object.freeze([
      localizedText(
        "The platform currency is EGP. Do not expect multi-currency checkout in Phase 1.",
        "عملة المنصة هي الجنيه المصري. الدفع بعملات متعددة غير متاح في المرحلة الأولى.",
      ),
      localizedText(
        "Escrow and live payment credentials are out of scope for this frontend demonstration.",
        "الضمان الحقيقي وبيانات الدفع الفعلية خارج نطاق عرض الواجهة.",
      ),
      localizedText(
        "Amounts shown on completed jobs are mock figures for UI review.",
        "المبالغ المعروضة في الأعمال المكتملة أرقام افتراضية لمراجعة الواجهة.",
      ),
    ]),
    tags: Object.freeze(["payments", "egp"]),
  }),

  Object.freeze({
    id: "help_article_contact_support",
    slug: "contacting-support",
    categoryId: "safety",
    title: localizedText(
      "Contact campus support",
      "تواصل مع دعم المجتمع الجامعي",
    ),
    summary: localizedText(
      "Use the Contact Support form for account, payment, or safety questions.",
      "استخدم نموذج التواصل مع الدعم لأسئلة الحساب أو الدفع أو السلامة.",
    ),
    body: Object.freeze([
      localizedText(
        "Describe what happened, include relevant order or project IDs when you have them, and attach evidence screenshots if helpful.",
        "صِف ما حدث، وأضف معرّفات الطلب أو المشروع ذات الصلة إن توفرت، وأرفق صورًا توضيحية عند الحاجة.",
      ),
      localizedText(
        "Phase 1 submissions are simulated. Committee ticket assignment is owned by other modules and is not implemented here.",
        "تقديمات المرحلة الأولى محاكاة. إسناد تذاكر اللجان مسؤولية وحدات أخرى، ولم يُنفّذ هنا.",
      ),
      localizedText(
        "You will see a confirmation screen after a successful simulated submit.",
        "ستظهر شاشة تأكيد بعد نجاح التقديم التجريبي.",
      ),
    ]),
    tags: Object.freeze(["support", "help"]),
  }),

  Object.freeze({
    id: "help_article_post_project",
    slug: "posting-a-project",
    categoryId: "projects-services",
    title: localizedText(
      "Posting a project (overview)",
      "نشر مشروع (نظرة عامة)",
    ),
    summary: localizedText(
      "Clients describe scope, budget in EGP, and timeline. Students send proposals.",
      "يحدّد العملاء النطاق والميزانية بالجنيه المصري والجدول الزمني، ويُرسل الطلاب العروض.",
    ),
    body: Object.freeze([
      localizedText(
        "Project posting UI is owned by other team members. This article explains the expected flow for Help Center completeness.",
        "واجهة نشر المشاريع مسؤولية أعضاء آخرين في الفريق. يشرح هذا المقال المسار المتوقع لاستكمال محتوى مركز المساعدة.",
      ),
      localizedText(
        "Students respond with proposals; acceptance starts the project workflow.",
        "يرد الطلاب بعروض، ويبدأ قبول العرض مسار المشروع.",
      ),
      localizedText(
        "If project screens are not wired yet, use mock actions labeled as integration callbacks in Member 5 demos.",
        "إذا لم تُربط شاشات المشروع بعد، استخدم الإجراءات الافتراضية المعلّمة كنقاط ربط في تجارب العضو الخامس.",
      ),
    ]),
    tags: Object.freeze(["projects", "clients"]),
  }),
]);

/**
 * Find one approved article by its stable ID.
 * Language is not part of the lookup. The same record holds both drafts.
 * An unknown or differently cased ID returns null.
 *
 * @param {string} articleId
 * @returns {(typeof HELP_ARTICLES)[number] | null}
 */
function getHelpArticleById(articleId) {
  const match = HELP_ARTICLES.find((article) => article.id === articleId);

  return match ?? null;
}

/**
 * Find one approved article by the slug used in /help/:articleSlug.
 * The comparison is exact and does not translate or normalize the slug.
 *
 * @param {string} slug
 * @returns {(typeof HELP_ARTICLES)[number] | null}
 */
function getHelpArticleBySlug(slug) {
  const match = HELP_ARTICLES.find((article) => article.slug === slug);

  return match ?? null;
}

module.exports = {
  HELP_ARTICLE_IDS,
  HELP_ARTICLES,
  HELP_TAG_LABELS,
  getHelpArticleById,
  getHelpArticleBySlug,
};
