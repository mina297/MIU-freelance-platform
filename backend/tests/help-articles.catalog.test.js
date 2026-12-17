const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const {
  HELP_ARTICLE_IDS,
  HELP_ARTICLES,
  HELP_CATEGORIES,
  HELP_LANGUAGE_DIRECTION,
  HELP_LANGUAGES,
  HELP_TAG_LABELS,
  HELP_TRANSLATION_STATUS,
  getHelpArticleById,
  getHelpArticleBySlug,
  getHelpCategoryById,
  localizedText,
  readLocalizedText,
  validateHelpCatalogue,
} = require("../src/modules/help");

const frontendRoot = path.resolve(__dirname, "../../frontend/src");

/**
 * Expected public identities and wording.
 * English sentences are the Phase 1 Help Center fixture.
 * Arabic sentences are the existing draft in helpMessages.js.
 * IDs were assigned for this catalogue and are shared by both languages.
 */
const EXPECTED_ARTICLES = [
  {
    id: "help_article_create_profile",
    slug: "create-your-profile",
    categoryId: "getting-started",
    tags: ["profile", "students", "clients"],
    title: {
      en: "Create and complete your profile",
      ar: "أنشئ ملفك الشخصي وأكمله",
    },
    summary: {
      en: "Add a photo, bio, skills, and links so clients can understand your work.",
      ar: "أضف صورة ونبذة ومهارات وروابط ليتعرّف العملاء على عملك.",
    },
    body: [
      {
        en: "Your public profile is how clients discover your skills. Keep your biography short, list concrete skills, and link only to portfolios you control.",
        ar: "ملفك العام وسيلة لاكتشاف العملاء لمهاراتك. اجعل النبذة مختصرة، واذكر مهارات محددة، واربط فقط بمعارض أعمال تملكها.",
      },
      {
        en: "Phase 1 uses fictional demo data. Saving profile edits in this preview updates local browser state only — it is not a production account system.",
        ar: "تستخدم المرحلة الأولى بيانات تجريبية افتراضية. حفظ تعديلات الملف في المعاينة يحدّث حالة المتصفح المحلية فقط، وليس نظام حسابات إنتاجيًا.",
      },
      {
        en: "Students and clients have separate workflows. Use the role that matches how you participate on the platform.",
        ar: "للطلاب والعملاء مسارات منفصلة. استخدم الدور الذي يوافق مشاركتك في المنصة.",
      },
    ],
  },
  {
    id: "help_article_reviews",
    slug: "how-reviews-work",
    categoryId: "reviews-profiles",
    tags: ["reviews", "ratings"],
    title: {
      en: "How reviews and ratings work",
      ar: "كيف تعمل التقييمات",
    },
    summary: {
      en: "Clients can leave a review after a completed order. Ratings use a 1–5 star scale.",
      ar: "يمكن للعملاء إضافة تقييم بعد إكمال الطلب، من نجمة إلى خمس نجوم.",
    },
    body: [
      {
        en: "Reviews become available only for fictional completed orders in Phase 1 demos.",
        ar: "تتاح التقييمات للطلبات الافتراضية المكتملة فقط في تجارب المرحلة الأولى.",
      },
      {
        en: "A rating summary shows the average and a star breakdown on student profiles.",
        ar: "يعرض ملخص التقييم المتوسط وتوزيع النجوم على ملفات الطلاب.",
      },
      {
        en: "Submitted reviews in this frontend are simulated and stored in local session state for the demo.",
        ar: "التقييمات المقدمة في هذه الواجهة تجريبية وتُحفظ في حالة الجلسة المحلية.",
      },
    ],
  },
  {
    id: "help_article_egp_payments",
    slug: "egp-payments-overview",
    categoryId: "payments",
    tags: ["payments", "egp"],
    title: {
      en: "Payments are in EGP only",
      ar: "المدفوعات بالجنيه المصري فقط",
    },
    summary: {
      en: "All prices and milestones on the platform use Egyptian pounds (EGP).",
      ar: "جميع الأسعار والمراحل المالية في المنصة بالجنيه المصري.",
    },
    body: [
      {
        en: "The platform currency is EGP. Do not expect multi-currency checkout in Phase 1.",
        ar: "عملة المنصة هي الجنيه المصري. الدفع بعملات متعددة غير متاح في المرحلة الأولى.",
      },
      {
        en: "Escrow and live payment credentials are out of scope for this frontend demonstration.",
        ar: "الضمان الحقيقي وبيانات الدفع الفعلية خارج نطاق عرض الواجهة.",
      },
      {
        en: "Amounts shown on completed jobs are mock figures for UI review.",
        ar: "المبالغ المعروضة في الأعمال المكتملة أرقام افتراضية لمراجعة الواجهة.",
      },
    ],
  },
  {
    id: "help_article_contact_support",
    slug: "contacting-support",
    categoryId: "safety",
    tags: ["support", "help"],
    title: {
      en: "Contact campus support",
      ar: "تواصل مع دعم المجتمع الجامعي",
    },
    summary: {
      en: "Use the Contact Support form for account, payment, or safety questions.",
      ar: "استخدم نموذج التواصل مع الدعم لأسئلة الحساب أو الدفع أو السلامة.",
    },
    body: [
      {
        en: "Describe what happened, include relevant order or project IDs when you have them, and attach evidence screenshots if helpful.",
        ar: "صِف ما حدث، وأضف معرّفات الطلب أو المشروع ذات الصلة إن توفرت، وأرفق صورًا توضيحية عند الحاجة.",
      },
      {
        en: "Phase 1 submissions are simulated. Committee ticket assignment is owned by other modules and is not implemented here.",
        ar: "تقديمات المرحلة الأولى محاكاة. إسناد تذاكر اللجان مسؤولية وحدات أخرى، ولم يُنفّذ هنا.",
      },
      {
        en: "You will see a confirmation screen after a successful simulated submit.",
        ar: "ستظهر شاشة تأكيد بعد نجاح التقديم التجريبي.",
      },
    ],
  },
  {
    id: "help_article_post_project",
    slug: "posting-a-project",
    categoryId: "projects-services",
    tags: ["projects", "clients"],
    title: {
      en: "Posting a project (overview)",
      ar: "نشر مشروع (نظرة عامة)",
    },
    summary: {
      en: "Clients describe scope, budget in EGP, and timeline. Students send proposals.",
      ar: "يحدّد العملاء النطاق والميزانية بالجنيه المصري والجدول الزمني، ويُرسل الطلاب العروض.",
    },
    body: [
      {
        en: "Project posting UI is owned by other team members. This article explains the expected flow for Help Center completeness.",
        ar: "واجهة نشر المشاريع مسؤولية أعضاء آخرين في الفريق. يشرح هذا المقال المسار المتوقع لاستكمال محتوى مركز المساعدة.",
      },
      {
        en: "Students respond with proposals; acceptance starts the project workflow.",
        ar: "يرد الطلاب بعروض، ويبدأ قبول العرض مسار المشروع.",
      },
      {
        en: "If project screens are not wired yet, use mock actions labeled as integration callbacks in Member 5 demos.",
        ar: "إذا لم تُربط شاشات المشروع بعد، استخدم الإجراءات الافتراضية المعلّمة كنقاط ربط في تجارب العضو الخامس.",
      },
    ],
  },
];

const EXPECTED_CATEGORIES = [
  {
    id: "getting-started",
    label: { en: "Getting started", ar: "البدء" },
    description: {
      en: "Accounts, roles, and first steps on the platform.",
      ar: null,
    },
  },
  {
    id: "projects-services",
    label: { en: "Projects & services", ar: "المشاريع والخدمات" },
    description: {
      en: "Posting work, proposals, and student services.",
      ar: null,
    },
  },
  {
    id: "payments",
    label: { en: "Payments & escrow", ar: "المدفوعات والضمان" },
    description: {
      en: "EGP payments, milestones, and simulated Phase 1 flows.",
      ar: null,
    },
  },
  {
    id: "reviews-profiles",
    label: { en: "Profiles & reviews", ar: "الملفات والتقييمات" },
    description: {
      en: "Public profiles, portfolios, and leaving feedback.",
      ar: null,
    },
  },
  {
    id: "safety",
    label: { en: "Safety & support", ar: "السلامة والدعم" },
    description: {
      en: "Reporting issues and contacting campus support.",
      ar: null,
    },
  },
];

/**
 * Build a source-catalogue snapshot for a validation failure.
 * The copy is independent of the frozen approved records. This is not a
 * public response, and an empty copy is not a successful empty article list.
 *
 * @param {object} [overrides]
 */
function catalogueWith(overrides = {}) {
  return {
    languages: HELP_LANGUAGES,
    translationStatus: HELP_TRANSLATION_STATUS,
    categories: HELP_CATEGORIES,
    articleIds: [...HELP_ARTICLE_IDS],
    articles: structuredClone(HELP_ARTICLES),
    tagLabels: HELP_TAG_LABELS,
    ...overrides,
  };
}

// English is the approved source. Arabic remains a draft awaiting review.
test("English stays approved and Arabic stays an unapproved draft", () => {
  assert.deepEqual(HELP_LANGUAGES, ["en", "ar"]);
  assert.equal(HELP_TRANSLATION_STATUS.en.status, "approved");
  assert.equal(HELP_TRANSLATION_STATUS.ar.status, "draft");
  assert.match(
    HELP_TRANSLATION_STATUS.ar.description,
    /not an approved university translation/i,
  );
  assert.equal(HELP_LANGUAGE_DIRECTION.en, "ltr");
  assert.equal(HELP_LANGUAGE_DIRECTION.ar, "rtl");
  assert.equal(validateHelpCatalogue(), true);
});

// One record carries both languages, so the ID cannot change with language.
test("article IDs are stable across English and Arabic", () => {
  assert.deepEqual(
    HELP_ARTICLES.map((article) => article.id),
    HELP_ARTICLE_IDS,
  );
  assert.deepEqual(
    HELP_ARTICLES.map((article) => article.id),
    EXPECTED_ARTICLES.map((article) => article.id),
  );

  for (const article of HELP_ARTICLES) {
    assert.equal(typeof article.id, "string");
    assert.equal(Object.hasOwn(article, "en"), false);
    assert.equal(Object.hasOwn(article, "ar"), false);
    assert.equal(article.title.arStatus, "draft");
    assert.equal(article.summary.arStatus, "draft");
    assert.equal(getHelpArticleById(article.id), article);
    assert.equal(readLocalizedText(article.title, "en"), article.title.en);
    assert.equal(readLocalizedText(article.title, "ar"), article.title.ar);
    assert.match(article.title.ar, /\p{Script=Arabic}/u);
    assert.doesNotMatch(article.title.en, /\p{Script=Arabic}/u);
  }
});

// Slugs, categories, tags, and both language fields stay on the original sentences.
test("articles preserve Phase 1 slugs, categories, tags, and wording", () => {
  assert.equal(HELP_ARTICLES.length, 5);

  HELP_ARTICLES.forEach((article, index) => {
    const expected = EXPECTED_ARTICLES[index];

    assert.equal(article.slug, expected.slug);
    assert.equal(article.categoryId, expected.categoryId);
    assert.deepEqual(article.tags, expected.tags);
    assert.equal(article.title.en, expected.title.en);
    assert.equal(article.title.ar, expected.title.ar);
    assert.equal(article.summary.en, expected.summary.en);
    assert.equal(article.summary.ar, expected.summary.ar);
    assert.equal(article.body.length, expected.body.length);

    article.body.forEach((paragraph, paragraphIndex) => {
      assert.equal(paragraph.en, expected.body[paragraphIndex].en);
      assert.equal(paragraph.ar, expected.body[paragraphIndex].ar);
      assert.equal(paragraph.arStatus, "draft");
    });

    assert.equal(getHelpArticleBySlug(article.slug), article);
    assert.equal(getHelpCategoryById(article.categoryId).id, article.categoryId);
  });
});

// The expected table must still be present in the Phase 1 files, not only in this test.
test("the same wording still exists in the Phase 1 Help Center sources", () => {
  const fixture = fs.readFileSync(
    path.join(frontendRoot, "data/fixtures/help.js"),
    "utf8",
  );
  const arabicDraft = fs.readFileSync(
    path.join(frontendRoot, "i18n/helpMessages.js"),
    "utf8",
  );

  for (const expected of EXPECTED_ARTICLES) {
    assert.equal(fixture.includes(expected.slug), true);
    assert.equal(fixture.includes(expected.title.en), true);
    assert.equal(fixture.includes(expected.summary.en), true);
    assert.equal(arabicDraft.includes(expected.title.ar), true);
    assert.equal(arabicDraft.includes(expected.summary.ar), true);

    for (const paragraph of expected.body) {
      assert.equal(fixture.includes(paragraph.en), true);
      assert.equal(arabicDraft.includes(paragraph.ar), true);
    }

    for (const tag of expected.tags) {
      assert.equal(fixture.includes(`"${tag}"`), true);
    }
  }
});

// Labels reuse existing Arabic drafts. Descriptions stay missing instead of gaining new Arabic.
test("categories keep their IDs, English copy, and existing Arabic labels", () => {
  assert.deepEqual(
    HELP_CATEGORIES.map((category) => category.id),
    EXPECTED_CATEGORIES.map((category) => category.id),
  );

  HELP_CATEGORIES.forEach((category, index) => {
    const expected = EXPECTED_CATEGORIES[index];

    assert.equal(category.label.en, expected.label.en);
    assert.equal(category.label.ar, expected.label.ar);
    assert.equal(category.label.arStatus, "draft");
    assert.equal(category.description.en, expected.description.en);
    assert.equal(category.description.ar, null);
    assert.equal(category.description.arStatus, "missing");
    assert.equal(readLocalizedText(category.description, "ar"), null);
    assert.equal(getHelpCategoryById(category.id), category);
  });

  const payments = getHelpCategoryById("payments");
  assert.notEqual(
    payments.description.en,
    "Track agreed prices and project milestones in EGP.",
  );
});

// Tag values remain the original tokens. Arabic is only a display label.
test("tag tokens stay unchanged and use their existing Arabic labels", () => {
  const expectedLabels = {
    profile: "ملف شخصي",
    students: "طلاب",
    clients: "عملاء",
    reviews: "تقييمات",
    ratings: "التقييمات",
    payments: "المدفوعات",
    egp: "جنيه مصري",
    support: "الدعم",
    help: "المساعدة",
    projects: "مشاريع",
  };

  assert.deepEqual(Object.keys(HELP_TAG_LABELS), Object.keys(expectedLabels));

  for (const [tag, arabicLabel] of Object.entries(expectedLabels)) {
    assert.equal(HELP_TAG_LABELS[tag].en, tag);
    assert.equal(HELP_TAG_LABELS[tag].ar, arabicLabel);
    assert.equal(HELP_TAG_LABELS[tag].arStatus, "draft");
  }
});

// Unknown identities resolve to null. An unsupported language is an error, not English.
test("lookups miss unknown records and reject an unsupported language", () => {
  assert.equal(getHelpArticleById("help_article_missing"), null);
  assert.equal(getHelpArticleBySlug("missing-article"), null);
  assert.equal(getHelpCategoryById("missing-category"), null);
  assert.throws(() => readLocalizedText(HELP_ARTICLES[0].title, "fr"));
  assert.throws(() => readLocalizedText(null, "en"));
});

// The static records cannot be edited in place, and they do not carry FAQ or ticket data.
test("catalogue records are frozen and contain no ticket or FAQ fields", () => {
  assert.equal(Object.isFrozen(HELP_ARTICLES), true);
  assert.equal(Object.isFrozen(HELP_CATEGORIES), true);
  assert.equal(Object.isFrozen(HELP_ARTICLE_IDS), true);

  for (const article of HELP_ARTICLES) {
    assert.equal(Object.isFrozen(article), true);
    assert.equal(Object.isFrozen(article.title), true);
    assert.equal(Object.isFrozen(article.body), true);
    assert.equal(Object.isFrozen(article.tags), true);
    assert.equal(Object.hasOwn(article, "question"), false);
    assert.equal(Object.hasOwn(article, "answer"), false);
    assert.equal(Object.hasOwn(article, "ticketId"), false);
    assert.equal(article.id.startsWith("faq_"), false);
  }
});

test("the Help Center module does not query a database or enable an empty demo switch", () => {
  const moduleDirectory = path.resolve(__dirname, "../src/modules/help");
  // The HTTP layer may name the application framework. No Help Center file may
  // load a database client or turn on an empty-catalogue switch.
  const httpFiles = new Set(["help.http.js", "help.routes.js"]);
  const fileNames = fs
    .readdirSync(moduleDirectory)
    .filter((fileName) => fileName.endsWith(".js"));

  assert.ok(fileNames.includes("help.routes.js"));

  for (const fileName of fileNames) {
    const source = fs.readFileSync(
      path.join(moduleDirectory, fileName),
      "utf8",
    );
    const lowered = source.toLowerCase();

    assert.equal(lowered.includes("prisma"), false, fileName);
    assert.equal(source.includes("HELP_CATALOG"), false, fileName);
    assert.equal(source.includes("DATABASE_URL"), false, fileName);
    assert.equal(source.includes("require(\"pg\")"), false, fileName);
    assert.equal(source.includes("require('pg')"), false, fileName);

    if (!httpFiles.has(fileName)) {
      assert.equal(lowered.includes("express"), false, fileName);
    }
  }
});

// A null Arabic value is an absent draft. A present Arabic value stays a draft.
test("localized text records a draft or an explicit missing translation", () => {
  const draft = localizedText("Approved English sentence.", "جملة عربية.");
  const missing = localizedText("Approved English sentence.", null);

  assert.equal(draft.arStatus, "draft");
  assert.equal(draft.ar, "جملة عربية.");
  assert.equal(Object.isFrozen(draft), true);

  assert.equal(missing.arStatus, "missing");
  assert.equal(missing.ar, null);
  assert.equal(readLocalizedText(missing, "en"), "Approved English sentence.");
  assert.equal(readLocalizedText(missing, "ar"), null);
});

// Blank text must not be stored as either an approved sentence or a draft.
test("localized text rejects blank English and blank Arabic", () => {
  assert.throws(() => localizedText("   ", "جملة عربية."));
  assert.throws(() => localizedText("", null));
  assert.throws(() => localizedText("Approved English sentence.", "   "));
  assert.throws(() => localizedText("Approved English sentence.", 12));
});

// Body and summary use the same reader as titles. Letter case is not a language code.
test("localized reading accepts only the catalogue languages", () => {
  const article = getHelpArticleById("help_article_egp_payments");

  assert.equal(readLocalizedText(article.summary, "en"), article.summary.en);
  assert.equal(readLocalizedText(article.body[0], "ar"), article.body[0].ar);
  assert.throws(() => readLocalizedText(article.title, "EN"));
  assert.throws(() => readLocalizedText(article.title, ""));
});

// Lookups do not normalize case or treat an empty string as the first record.
test("article and category lookups require the exact stored identity", () => {
  assert.equal(getHelpArticleById(""), null);
  assert.equal(getHelpArticleById("HELP_ARTICLE_CREATE_PROFILE"), null);
  assert.equal(getHelpArticleBySlug("Create-Your-Profile"), null);
  assert.equal(getHelpCategoryById("Getting-started"), null);
  assert.equal(Object.isFrozen(HELP_TAG_LABELS.profile), true);
  assert.equal(Object.isFrozen(HELP_LANGUAGE_DIRECTION), true);
});

// These failures belong to a damaged source catalogue. They do not forbid a
// later public response whose article array is empty.
test("source validation rejects a damaged catalogue and still accepts the approved one", () => {
  const emptySource = catalogueWith({
    articleIds: [],
    articles: [],
  });
  const reorderedIds = catalogueWith({
    articleIds: [...HELP_ARTICLE_IDS].reverse(),
  });
  const duplicateArticles = structuredClone(HELP_ARTICLES);

  duplicateArticles[1].id = duplicateArticles[0].id;

  const duplicateIds = [...HELP_ARTICLE_IDS];

  duplicateIds[1] = duplicateIds[0];

  const unknownCategory = structuredClone(HELP_ARTICLES);

  unknownCategory[0].categoryId = "not-a-category";

  const missingDraft = structuredClone(HELP_ARTICLES);

  missingDraft[0].title = {
    en: missingDraft[0].title.en,
    ar: null,
    arStatus: "missing",
  };

  const unknownTag = structuredClone(HELP_ARTICLES);

  unknownTag[0].tags = ["not-a-tag"];

  assert.throws(
    () => validateHelpCatalogue(emptySource),
    /approved Help Center catalogue/,
  );
  assert.throws(
    () => validateHelpCatalogue(reorderedIds),
    /must keep ID/,
  );
  assert.throws(
    () =>
      validateHelpCatalogue(
        catalogueWith({
          articleIds: duplicateIds,
          articles: duplicateArticles,
        }),
      ),
    /Duplicate Help Center article identity/,
  );
  assert.throws(
    () => validateHelpCatalogue(catalogueWith({ articles: unknownCategory })),
    /unknown category/,
  );
  assert.throws(
    () => validateHelpCatalogue(catalogueWith({ articles: missingDraft })),
    /missing its existing Arabic draft/,
  );
  assert.throws(
    () => validateHelpCatalogue(catalogueWith({ articles: unknownTag })),
    /unknown tag/,
  );

  assert.equal(validateHelpCatalogue(), true);
  assert.equal(HELP_ARTICLES.length, 5);
});
