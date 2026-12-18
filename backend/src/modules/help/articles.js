/**
 * The five public Help Center articles (Member 4, M4-01), taken from the Phase 1
 * fixture (frontend/src/data/fixtures/help.js) with the Arabic drafts from
 * frontend/src/i18n/helpMessages.js. English and Arabic are fields of one record,
 * so ids, slugs, categories and tags are the same in both languages.
 */
const { localizedText: t } = require("./contentStatus");

const article = (fields) => Object.freeze({ ...fields, body: Object.freeze(fields.body), tags: Object.freeze(fields.tags) });

const HELP_ARTICLES = Object.freeze([
  article({
    id: "help_article_create_profile",
    slug: "create-your-profile",
    categoryId: "getting-started",
    title: t("Create and complete your profile", "أنشئ ملفك الشخصي وأكمله"),
    summary: t("Add a photo, bio, skills, and links so clients can understand your work.", "أضف صورة ونبذة ومهارات وروابط ليتعرّف العملاء على عملك."),
    body: [
      t("Your public profile is how clients discover your skills. Keep your biography short, list concrete skills, and link only to portfolios you control.", "ملفك العام وسيلة لاكتشاف العملاء لمهاراتك. اجعل النبذة مختصرة، واذكر مهارات محددة، واربط فقط بمعارض أعمال تملكها."),
      t("Phase 1 uses fictional demo data. Saving profile edits in this preview updates local browser state only — it is not a production account system.", "تستخدم المرحلة الأولى بيانات تجريبية افتراضية. حفظ تعديلات الملف في المعاينة يحدّث حالة المتصفح المحلية فقط، وليس نظام حسابات إنتاجيًا."),
      t("Students and clients have separate workflows. Use the role that matches how you participate on the platform.", "للطلاب والعملاء مسارات منفصلة. استخدم الدور الذي يوافق مشاركتك في المنصة."),
    ],
    tags: ["profile","students","clients"],
  }),
  article({
    id: "help_article_reviews",
    slug: "how-reviews-work",
    categoryId: "reviews-profiles",
    title: t("How reviews and ratings work", "كيف تعمل التقييمات"),
    summary: t("Clients can leave a review after a completed order. Ratings use a 1–5 star scale.", "يمكن للعملاء إضافة تقييم بعد إكمال الطلب، من نجمة إلى خمس نجوم."),
    body: [
      t("Reviews become available only for fictional completed orders in Phase 1 demos.", "تتاح التقييمات للطلبات الافتراضية المكتملة فقط في تجارب المرحلة الأولى."),
      t("A rating summary shows the average and a star breakdown on student profiles.", "يعرض ملخص التقييم المتوسط وتوزيع النجوم على ملفات الطلاب."),
      t("Submitted reviews in this frontend are simulated and stored in local session state for the demo.", "التقييمات المقدمة في هذه الواجهة تجريبية وتُحفظ في حالة الجلسة المحلية."),
    ],
    tags: ["reviews","ratings"],
  }),
  article({
    id: "help_article_egp_payments",
    slug: "egp-payments-overview",
    categoryId: "payments",
    title: t("Payments are in EGP only", "المدفوعات بالجنيه المصري فقط"),
    summary: t("All prices and milestones on the platform use Egyptian pounds (EGP).", "جميع الأسعار والمراحل المالية في المنصة بالجنيه المصري."),
    body: [
      t("The platform currency is EGP. Do not expect multi-currency checkout in Phase 1.", "عملة المنصة هي الجنيه المصري. الدفع بعملات متعددة غير متاح في المرحلة الأولى."),
      t("Escrow and live payment credentials are out of scope for this frontend demonstration.", "الضمان الحقيقي وبيانات الدفع الفعلية خارج نطاق عرض الواجهة."),
      t("Amounts shown on completed jobs are mock figures for UI review.", "المبالغ المعروضة في الأعمال المكتملة أرقام افتراضية لمراجعة الواجهة."),
    ],
    tags: ["payments","egp"],
  }),
  article({
    id: "help_article_contact_support",
    slug: "contacting-support",
    categoryId: "safety",
    title: t("Contact campus support", "تواصل مع دعم المجتمع الجامعي"),
    summary: t("Use the Contact Support form for account, payment, or safety questions.", "استخدم نموذج التواصل مع الدعم لأسئلة الحساب أو الدفع أو السلامة."),
    body: [
      t("Describe what happened, include relevant order or project IDs when you have them, and attach evidence screenshots if helpful.", "صِف ما حدث، وأضف معرّفات الطلب أو المشروع ذات الصلة إن توفرت، وأرفق صورًا توضيحية عند الحاجة."),
      t("Phase 1 submissions are simulated. Committee ticket assignment is owned by other modules and is not implemented here.", "تقديمات المرحلة الأولى محاكاة. إسناد تذاكر اللجان مسؤولية وحدات أخرى، ولم يُنفّذ هنا."),
      t("You will see a confirmation screen after a successful simulated submit.", "ستظهر شاشة تأكيد بعد نجاح التقديم التجريبي."),
    ],
    tags: ["support","help"],
  }),
  article({
    id: "help_article_post_project",
    slug: "posting-a-project",
    categoryId: "projects-services",
    title: t("Posting a project (overview)", "نشر مشروع (نظرة عامة)"),
    summary: t("Clients describe scope, budget in EGP, and timeline. Students send proposals.", "يحدّد العملاء النطاق والميزانية بالجنيه المصري والجدول الزمني، ويُرسل الطلاب العروض."),
    body: [
      t("Project posting UI is owned by other team members. This article explains the expected flow for Help Center completeness.", "واجهة نشر المشاريع مسؤولية أعضاء آخرين في الفريق. يشرح هذا المقال المسار المتوقع لاستكمال محتوى مركز المساعدة."),
      t("Students respond with proposals; acceptance starts the project workflow.", "يرد الطلاب بعروض، ويبدأ قبول العرض مسار المشروع."),
      t("If project screens are not wired yet, use mock actions labeled as integration callbacks in Member 5 demos.", "إذا لم تُربط شاشات المشروع بعد، استخدم الإجراءات الافتراضية المعلّمة كنقاط ربط في تجارب العضو الخامس."),
    ],
    tags: ["projects","clients"],
  }),
]);

module.exports = { HELP_ARTICLES };
