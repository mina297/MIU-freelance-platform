// Discussion demo data for the shared Supabase database.
//
//   node scripts/seed-demo.js --yes      replace the demo data (remove, then create)
//   node scripts/seed-demo.js --remove   remove the demo data only
//
// Every person here is fictional. Demo accounts use the reserved domain demo.miu.test
// and all sign in with DEMO_PASSWORD. Removal deletes only rows that belong to demo
// accounts (plus rows other users attached to demo projects, services or orders), so
// real team data is never touched. Payments are sandbox records: no money moves.
require("dotenv").config({ quiet: true });
const crypto = require("node:crypto");
const { hashPassword } = require("../src/features/auth/passwords");

const DEMO_DOMAIN = "@demo.miu.test";
const DEMO_PASSWORD = "MiuDemo2026!";
const DAY = 86400000;
const now = Date.now();
const ago = (days, hours = 0) => new Date(now - days * DAY - hours * 3600000);
const ahead = (days) => new Date(now + days * DAY);
const uid = () => crypto.randomUUID();
const egp = (n) => Math.round(n * 100);

const CATEGORIES = [
  { id: "web_development", label: "Web Development" },
  { id: "graphic_design", label: "Graphic Design" },
  { id: "writing", label: "Writing & Content" },
  { id: "mobile_development", label: "Mobile Development" },
  { id: "data_analysis", label: "Data Analysis" },
  { id: "video_editing", label: "Video & Animation" },
  { id: "translation", label: "Translation" },
];
const SKILLS = [
  ["react", "React"], ["responsive_design", "Responsive Design"], ["figma", "Figma"],
  ["content_writing", "Content Writing"], ["node_js", "Node.js"], ["python", "Python"],
  ["ui_design", "UI Design"], ["branding", "Branding"], ["illustrator", "Adobe Illustrator"],
  ["seo", "SEO"], ["arabic_english", "Arabic ↔ English"], ["data_visualization", "Data Visualization"],
  ["flutter", "Flutter"], ["premiere_pro", "Premiere Pro"], ["excel", "Excel"],
].map(([id, label]) => ({ id, label }));

// ---------------------------------------------------------------- people
const P = (key, firstName, lastName, role, extra = {}) => ({ key, firstName, lastName, role, email: `${key}${DEMO_DOMAIN}`, ...extra });
const PEOPLE = [
  P("admin", "Hany", "Mostafa", "ADMIN", { verificationStatus: "APPROVED" }),
  P("verify", "Rania", "Saad", "COMMITTEE", { committee: "VERIFICATION", verificationStatus: "APPROVED" }),
  P("marketops", "Karim", "Fawzy", "COMMITTEE", { committee: "MARKETPLACE_OPERATIONS", verificationStatus: "APPROVED" }),
  P("finance", "Dina", "Lotfy", "COMMITTEE", { committee: "FINANCE", verificationStatus: "APPROVED" }),
  P("support", "Omar", "Galal", "COMMITTEE", { committee: "SUPPORT_DISPUTES", verificationStatus: "APPROVED" }),
  P("aiquality", "Nour", "Hamdy", "COMMITTEE", { committee: "AI_QUALITY", verificationStatus: "APPROVED" }),
  P("salma", "Salma", "Farid", "STUDENT", { verificationStatus: "APPROVED", profile: {
    headline: "UI/UX designer · Figma and design systems", location: "Cairo, Egypt", rateEGP: "350",
    shortBio: "Third-year MIU computer science student who designs clean, accessible interfaces for startups and student clubs.",
    about: "I turn rough ideas into clickable Figma prototypes and tidy design systems. I have designed apps for three campus clubs and two local startups.",
    skills: ["Figma", "UI Design", "Responsive Design", "Branding"], languages: ["Arabic", "English"] } }),
  P("youssef", "Youssef", "Adel", "STUDENT", { verificationStatus: "APPROVED", profile: {
    headline: "Full-stack web developer · React and Node.js", location: "Giza, Egypt", rateEGP: "450",
    shortBio: "Fourth-year MIU student building fast React front ends and Node.js APIs.",
    about: "I build responsive websites and dashboards end to end, from database to deployment, with clean, tested code.",
    skills: ["React", "Node.js", "Responsive Design"], languages: ["Arabic", "English"] } }),
  P("mariam", "Mariam", "Khaled", "STUDENT", { verificationStatus: "APPROVED", profile: {
    headline: "Brand identity and illustration", location: "Cairo, Egypt", rateEGP: "300",
    shortBio: "Graphic design student creating logos, brand kits and social media illustrations.",
    about: "Logos, colour palettes, packaging and Instagram templates that keep a brand consistent everywhere.",
    skills: ["Branding", "Adobe Illustrator", "Figma"], languages: ["Arabic", "English", "French"] } }),
  P("ahmed", "Ahmed", "Samir", "STUDENT", { verificationStatus: "APPROVED", profile: {
    headline: "Data analyst · Python, Excel and dashboards", location: "Alexandria, Egypt", rateEGP: "400",
    shortBio: "Business informatics student who cleans data and builds clear dashboards.",
    about: "I analyse sales and survey data with Python and Excel and present the findings as simple charts.",
    skills: ["Python", "Excel", "Data Visualization"], languages: ["Arabic", "English"] } }),
  P("laila", "Laila", "Hassan", "STUDENT", { verificationStatus: "APPROVED", profile: {
    headline: "Content writer and Arabic ↔ English translator", location: "Cairo, Egypt", rateEGP: "250",
    shortBio: "Mass communication student writing blog posts, SEO copy and accurate translations.",
    about: "Clear, friendly copy in English and Arabic, optimised for search and checked twice.",
    skills: ["Content Writing", "SEO", "Arabic ↔ English"], languages: ["Arabic", "English"] } }),
  P("omar.s", "Omar", "Tarek", "STUDENT", { verificationStatus: "PENDING", profile: {
    headline: "Flutter mobile developer", location: "New Cairo, Egypt", rateEGP: "500",
    shortBio: "Builds cross-platform mobile apps with Flutter and Firebase.",
    about: "From wireframe to store-ready build: Flutter apps with clean architecture.",
    skills: ["Flutter", "UI Design"], languages: ["Arabic", "English"] } }),
  P("nadia", "Nadia", "Fouad", "CLIENT", { verificationStatus: "APPROVED", profile: {
    headline: "Founder, Nile Bites (food delivery startup)", location: "Cairo, Egypt",
    shortBio: "Small startup looking for talented students for design and web work.", skills: [], languages: ["Arabic", "English"] } }),
  P("tamer", "Tamer", "Wagdy", "CLIENT", { verificationStatus: "APPROVED", profile: {
    headline: "Marketing manager, Delta Sports Club", location: "Giza, Egypt",
    shortBio: "We hire students for content, video and social media projects.", skills: [], languages: ["Arabic"] } }),
  P("hoda", "Hoda", "Ismail", "CLIENT", { verificationStatus: "APPROVED", profile: {
    headline: "MIU staff member · research unit", location: "Cairo, Egypt",
    shortBio: "Needs help with data analysis and report design for research projects.", skills: [], languages: ["Arabic", "English"] } }),
  P("sherif", "Sherif", "Nabil", "CLIENT", { verificationStatus: "RESUBMISSION_REQUESTED", profile: {
    headline: "Owner, Sherif Print House", location: "Mansoura, Egypt",
    shortBio: "Print shop looking for brand designers.", skills: [], languages: ["Arabic"] } }),
];

function assertTarget() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set in backend/.env.");
  return new URL(url).hostname;
}

// ---------------------------------------------------------------- removal
async function removeDemo(prisma) {
  const users = await prisma.user.findMany({ where: { email: { endsWith: DEMO_DOMAIN } }, select: { id: true } });
  const ids = users.map((u) => u.id);
  if (!ids.length) return 0;
  const projects = (await prisma.project.findMany({ where: { clientId: { in: ids } }, select: { id: true } })).map((r) => r.id);
  const services = (await prisma.service.findMany({ where: { studentId: { in: ids } }, select: { id: true } })).map((r) => r.id);
  const orders = (await prisma.order.findMany({
    where: { OR: [{ clientId: { in: ids } }, { studentId: { in: ids } }, { projectId: { in: projects } }, { serviceId: { in: services } }] },
    select: { id: true } })).map((r) => r.id);
  const payments = (await prisma.payment.findMany({ where: { orderId: { in: orders } }, select: { id: true } })).map((r) => r.id);
  const reviews = (await prisma.review.findMany({ where: { orderId: { in: orders } }, select: { id: true } })).map((r) => r.id);
  const vcases = (await prisma.verificationCase.findMany({ where: { userId: { in: ids } }, select: { id: true } })).map((r) => r.id);
  const subjects = [...projects, ...services, ...orders, ...reviews, ...vcases, ...payments];
  const cases = (await prisma.reviewCase.findMany({
    where: { OR: [{ dedupeKey: { startsWith: "demo:" } }, { subjectId: { in: subjects } }, { assigneeId: { in: ids } }, { createdById: { in: ids } }] },
    select: { id: true } })).map((r) => r.id);
  const files = (await prisma.privateFile.findMany({ where: { ownerId: { in: ids } }, select: { id: true } })).map((r) => r.id);

  await prisma.$transaction([
    prisma.providerEvent.deleteMany({ where: { paymentId: { in: payments } } }),
    prisma.paymentTransaction.deleteMany({ where: { paymentId: { in: payments } } }),
    prisma.payment.deleteMany({ where: { id: { in: payments } } }),
    prisma.escrowEvent.deleteMany({ where: { orderId: { in: orders } } }),
    prisma.escrowRecord.deleteMany({ where: { orderId: { in: orders } } }),
    prisma.revisionRequest.deleteMany({ where: { orderId: { in: orders } } }),
    prisma.delivery.deleteMany({ where: { orderId: { in: orders } } }),
    prisma.orderRequirement.deleteMany({ where: { orderId: { in: orders } } }),
    prisma.review.deleteMany({ where: { orderId: { in: orders } } }),
    prisma.orderAttachment.deleteMany({ where: { OR: [{ orderId: { in: orders } }, { fileId: { in: files } }] } }),
    prisma.orderMessage.deleteMany({ where: { OR: [{ orderId: { in: orders } }, { senderId: { in: ids } }] } }),
    prisma.orderMessageRead.deleteMany({ where: { orderId: { in: orders } } }),
    prisma.notification.deleteMany({ where: { OR: [{ orderId: { in: orders } }, { userId: { in: ids } }] } }),
    prisma.notificationEmail.deleteMany({ where: { OR: [{ orderId: { in: orders } }, { userId: { in: ids } }] } }),
    prisma.reviewCaseEvent.deleteMany({ where: { caseId: { in: cases } } }),
    prisma.reviewCase.deleteMany({ where: { id: { in: cases } } }),
    prisma.verificationCase.deleteMany({ where: { id: { in: vcases } } }),
    prisma.order.deleteMany({ where: { id: { in: orders } } }),
    prisma.proposal.deleteMany({ where: { OR: [{ projectId: { in: projects } }, { studentId: { in: ids } }] } }),
    prisma.project.deleteMany({ where: { id: { in: projects } } }),
    prisma.servicePackage.deleteMany({ where: { serviceId: { in: services } } }),
    prisma.serviceExtra.deleteMany({ where: { serviceId: { in: services } } }),
    prisma.service.deleteMany({ where: { id: { in: services } } }),
    prisma.portfolioItem.deleteMany({ where: { ownerId: { in: ids } } }),
    prisma.privateFile.deleteMany({ where: { id: { in: files } } }),
    prisma.profile.deleteMany({ where: { userId: { in: ids } } }),
    prisma.session.deleteMany({ where: { userId: { in: ids } } }),
    prisma.passwordReset.deleteMany({ where: { userId: { in: ids } } }),
    prisma.passwordHistory.deleteMany({ where: { userId: { in: ids } } }),
    prisma.auditEvent.deleteMany({ where: { OR: [{ actorId: { in: ids } }, { targetId: { in: [...ids, ...subjects, ...cases] } }] } }),
    prisma.committeeAccount.deleteMany({ where: { userId: { in: ids } } }),
    prisma.user.deleteMany({ where: { id: { in: ids } } }),
  ]);
  return ids.length;
}

// ---------------------------------------------------------------- creation
async function createDemo(prisma) {
  for (const c of CATEGORIES) await prisma.category.upsert({ where: { id: c.id }, update: {}, create: c });
  for (const s of SKILLS) await prisma.skill.upsert({ where: { id: s.id }, update: {}, create: s });

  const passwordHash = await hashPassword(DEMO_PASSWORD);
  const U = {};
  for (const p of PEOPLE) {
    const user = await prisma.user.create({ data: {
      firstName: p.firstName, lastName: p.lastName, email: p.email, role: p.role, passwordHash,
      verificationStatus: p.verificationStatus ?? "PENDING", country: "Egypt", termsAcceptedAt: ago(40),
      createdAt: ago(45),
    } });
    U[p.key] = user.id;
    if (p.profile) await prisma.profile.create({ data: { userId: user.id, isPublic: true, data: p.profile } });
  }
  for (const p of PEOPLE.filter((x) => x.committee)) {
    const acc = await prisma.committeeAccount.create({ data: { userId: U[p.key], committee: p.committee, createdById: U.admin, createdAt: ago(44) } });
    await prisma.auditEvent.create({ data: { actorId: U.admin, action: "committee_account.created", targetType: "CommitteeAccount", targetId: acc.id, reason: `Assigned to ${p.committee}.`, createdAt: ago(44) } });
  }

  // ---- services (service-based hiring)
  const SERVICES = [
    ["salma", "I will design a modern mobile app UI in Figma", "graphic_design", ["figma", "ui_design"],
      "Clean, accessible app screens with a reusable component library and a clickable prototype.",
      [["Basic", "5 screens, one revision", 1500, 4], ["Standard", "10 screens, prototype, two revisions", 2800, 7], ["Premium", "20 screens, design system, unlimited revisions", 5000, 12]],
      [["Extra screen", "One more designed screen", 250, 1], ["Source file handover", "Organised Figma file with components", 400, 0]]],
    ["youssef", "I will build a responsive React website for your business", "web_development", ["react", "node_js", "responsive_design"],
      "A fast, mobile-friendly website built with React, ready to deploy.",
      [["Basic", "Landing page, up to 3 sections", 2000, 5], ["Standard", "Up to 5 pages with contact form", 4500, 10], ["Premium", "Full site with admin dashboard and API", 9000, 18]],
      [["SEO setup", "Meta tags, sitemap and analytics", 600, 1], ["Express delivery", "Delivered 3 days sooner", 1000, 0]]],
    ["mariam", "I will create a complete brand identity kit", "graphic_design", ["branding", "illustrator"],
      "Logo, colour palette, typography and social media templates.",
      [["Basic", "Logo with two concepts", 900, 3], ["Standard", "Logo, palette and business card", 1800, 6], ["Premium", "Full brand kit and 10 social templates", 3500, 10]],
      [["Packaging mockup", "3D mockup of your product box", 500, 2]]],
    ["ahmed", "I will analyse your data and build an Excel or Python dashboard", "data_analysis", ["python", "excel", "data_visualization"],
      "Clean data, clear charts and a short written summary of the findings.",
      [["Basic", "Clean one dataset, 3 charts", 1200, 3], ["Standard", "Dashboard with up to 8 charts", 2500, 6], ["Premium", "Interactive dashboard and full report", 4200, 10]],
      [["Extra dataset", "Analyse one more data source", 500, 2]]],
    ["laila", "I will write SEO blog posts in English or Arabic", "writing", ["content_writing", "seo"],
      "Researched, original articles written for your audience and for search engines.",
      [["Basic", "One 800-word article", 400, 2], ["Standard", "Three articles with keyword research", 1100, 5], ["Premium", "Six articles and a content plan", 2000, 9]],
      [["Arabic version", "Translate each article into Arabic", 300, 2]]],
    ["laila", "I will translate documents between Arabic and English", "translation", ["arabic_english"],
      "Accurate, natural translation of documents, websites and subtitles.",
      [["Basic", "Up to 1,000 words", 350, 2], ["Standard", "Up to 3,000 words", 900, 4], ["Premium", "Up to 6,000 words with proofreading", 1600, 7]],
      []],
    ["omar.s", "I will build a cross-platform Flutter app", "mobile_development", ["flutter", "ui_design"],
      "Android and iOS app from one codebase, with Firebase login and data.",
      [["Basic", "3-screen app prototype", 3000, 7], ["Standard", "App with login and database", 6500, 14], ["Premium", "Store-ready app with admin panel", 12000, 25]],
      [["App store upload", "Prepare and upload builds", 800, 2]], "PAUSED"],
  ];
  const S = [];
  for (const [owner, title, categoryId, skills, description, packages, extras, status = "PUBLISHED"] of SERVICES) {
    const cheapest = packages[0];
    const svc = await prisma.service.create({ data: {
      studentId: U[owner], title, description, categoryId, status, publishedAt: ago(30), createdAt: ago(32),
      startingPricePiastres: egp(cheapest[2]), startingDeliveryDays: cheapest[3],
      skills: { connect: skills.map((id) => ({ id })) },
      packages: { create: packages.map(([name, desc, price, days], i) => ({ name, description: desc, includedFeatures: desc.split(/, | and /), pricePiastres: egp(price), deliveryDays: days, position: i })) },
      extras: { create: extras.map(([t, d, price, days], i) => ({ title: t, description: d, additionalPricePiastres: egp(price), additionalDays: days, position: i })) },
    }, include: { packages: { orderBy: { position: "asc" } }, extras: true } });
    S.push(svc);
  }

  // ---- projects (project-based hiring)
  const PROJECTS = [
    ["nadia", "Redesign the Nile Bites mobile ordering app", "graphic_design", ["figma", "ui_design"], 6000, 20, "OPEN",
      "Our food delivery app feels dated. We need a fresh, accessible UI for the ordering flow.",
      "Home, menu, cart and checkout screens for Android and iOS.", ["Figma file with all screens", "Clickable prototype", "Style guide"]],
    ["nadia", "Landing page for our new catering service", "web_development", ["react", "responsive_design"], 4000, 14, "OPEN",
      "A one-page website that explains the catering service and collects orders.", "Responsive React landing page with an order form.", ["Deployed website", "Source code"]],
    ["tamer", "Write 10 blog posts about youth sports", "writing", ["content_writing", "seo"], 2500, 21, "OPEN",
      "Friendly articles for parents about the benefits of sports for children.", "Ten 700-word posts with SEO keywords.", ["10 articles in Google Docs"]],
    ["hoda", "Analyse a student satisfaction survey", "data_analysis", ["python", "data_visualization"], 3500, 12, "OPEN",
      "We collected 600 survey responses and need clear findings for a report.", "Cleaning, analysis and 8 to 10 charts.", ["Charts", "Short written summary", "Clean dataset"]],
    ["tamer", "Promo video for the summer sports camp", "video_editing", ["premiere_pro"], 3000, 10, "OPEN",
      "A 60-second promotional video from footage we will provide.", "Editing, music, captions in Arabic.", ["60-second video", "Vertical version for Reels"]],
    ["nadia", "Logo and brand kit for Nile Bites", "graphic_design", ["branding", "illustrator"], 2500, 10, "SELECTED",
      "We need a recognisable logo and colours for the app and delivery bags.", "Logo, palette, typography.", ["Logo files", "Brand guide PDF"]],
    ["hoda", "Research dashboard for the MIU research unit", "data_analysis", ["excel", "data_visualization"], 3000, 10, "SELECTED",
      "Track publications and grants per department in one dashboard.", "Excel dashboard with filters.", ["Excel dashboard", "User guide"]],
    ["tamer", "Club website content in Arabic", "translation", ["arabic_english"], 1500, 7, "CLOSED",
      "Translate the club website pages into Arabic.", "About 4,000 words.", ["Translated pages"]],
    ["hoda", "Poster design for research day (draft)", "graphic_design", ["branding"], 800, 9, "DRAFT",
      "Poster for the annual research day.", "A2 poster.", ["Print-ready PDF"]],
  ];
  const PR = [];
  for (const [owner, title, categoryId, skills, budget, deadlineDays, status, description, scope, deliverables] of PROJECTS) {
    PR.push(await prisma.project.create({ data: {
      clientId: U[owner], title, description, scope, deliverables, categoryId, status,
      budgetPiastres: egp(budget), deadline: ahead(deadlineDays), publishedAt: status === "DRAFT" ? null : ago(12),
      createdAt: ago(14), skills: { connect: skills.map((id) => ({ id })) },
    }, include: { skills: true } }));
  }

  const PROPOSALS = [
    [0, "salma", 5500, 18, "SHORTLISTED", "I have designed two food ordering apps for campus clubs. I will start with user flows, then high-fidelity screens and a prototype."],
    [0, "mariam", 5000, 20, "SUBMITTED", "I can redesign the app with a warm, friendly brand feel that matches Nile Bites."],
    [0, "omar.s", 6000, 15, "SUBMITTED", "As a Flutter developer I design screens that are easy to build. I can also help with the implementation later."],
    [1, "youssef", 3800, 10, "SHORTLISTED", "I will build the landing page in React with an order form that emails you each request."],
    [2, "laila", 2300, 18, "SUBMITTED", "I write about health and sports for two blogs and can deliver all ten posts with keyword research."],
    [3, "ahmed", 3200, 10, "SHORTLISTED", "I will clean the survey data in Python and present the main findings in clear charts."],
    [3, "youssef", 3400, 12, "REJECTED", "I can build an interactive web dashboard for the survey results."],
    [5, "mariam", 2400, 8, "ACCEPTED", "Brand identity is my main focus. You will get three logo concepts and a full brand guide."],
    [5, "salma", 2500, 10, "REJECTED", "I can design a logo that works well inside the app."],
    [6, "ahmed", 2800, 9, "ACCEPTED", "I build Excel dashboards with slicers and charts every week. I will add a short user guide."],
    [7, "laila", 1400, 6, "ACCEPTED", "Native Arabic speaker with translation experience for sports clubs."],
  ];
  const PP = [];
  for (const [pi, student, price, days, status, coverMessage] of PROPOSALS) {
    PP.push(await prisma.proposal.create({ data: { projectId: PR[pi].id, studentId: U[student], pricePiastres: egp(price), deliveryDays: days, status, coverMessage, createdAt: ago(10) } }));
  }

  // ---- orders across the whole lifecycle
  const projectTerms = (pr, pp) => ({ type: "project",
    project: { id: pr.id, title: pr.title, description: pr.description, scope: pr.scope, deliverables: pr.deliverables, categoryId: pr.categoryId,
      skillIds: pr.skills.map((s) => s.id).sort(), budgetPiastres: pr.budgetPiastres, deadline: pr.deadline.toISOString().slice(0, 10) },
    proposal: { id: pp.id, pricePiastres: pp.pricePiastres, deliveryDays: pp.deliveryDays } });
  const serviceTerms = (svc, pkgIndex, extraIdx = []) => {
    const pkg = svc.packages[pkgIndex]; const extras = extraIdx.map((i) => svc.extras[i]);
    const total = pkg.pricePiastres + extras.reduce((a, e) => a + e.additionalPricePiastres, 0);
    const days = pkg.deliveryDays + extras.reduce((a, e) => a + e.additionalDays, 0);
    return { pkg, total, days, terms: { type: "service", service: { id: svc.id },
      package: { id: pkg.id, name: pkg.name, description: pkg.description, includedFeatures: pkg.includedFeatures, pricePiastres: pkg.pricePiastres, deliveryDays: pkg.deliveryDays },
      extras: extras.map((e) => ({ id: e.id, title: e.title, description: e.description, additionalPricePiastres: e.additionalPricePiastres, additionalDays: e.additionalDays })),
      totalPiastres: total, deliveryDays: days } };
  };

  const O = {};
  async function projectOrder(key, pi, ppi, status, createdDays) {
    const pr = PR[pi], pp = PP[ppi];
    O[key] = await prisma.order.create({ data: { source: "PROJECT", clientId: pr.clientId, studentId: pp.studentId, projectId: pr.id, proposalId: pp.id,
      agreedAmountPiastres: pp.pricePiastres, deliveryDays: pp.deliveryDays, terms: projectTerms(pr, pp), status, createdAt: ago(createdDays) } });
  }
  async function serviceOrder(key, client, si, pkgIndex, extras, status, createdDays) {
    const svc = S[si]; const q = serviceTerms(svc, pkgIndex, extras);
    O[key] = await prisma.order.create({ data: { source: "SERVICE", clientId: U[client], studentId: svc.studentId, serviceId: svc.id, servicePackageId: q.pkg.id,
      agreedAmountPiastres: q.total, deliveryDays: q.days, terms: q.terms, status, requestKey: `demo-${key}`, requestFingerprint: `demo-${key}`, createdAt: ago(createdDays) } });
  }
  await projectOrder("brand", 5, 7, "COMPLETED", 20);          // Nadia ← Mariam, finished and reviewed
  await projectOrder("dashboard", 6, 9, "DELIVERED", 9);       // Hoda ← Ahmed, waiting for acceptance
  await projectOrder("translate", 7, 10, "COMPLETED", 30);     // Tamer ← Laila
  await serviceOrder("appui", "nadia", 0, 1, [1], "IN_PROGRESS", 5);   // Nadia ← Salma
  await serviceOrder("website", "hoda", 1, 0, [0], "REVISION_REQUESTED", 11); // Hoda ← Youssef
  await serviceOrder("blog", "tamer", 4, 1, [], "COMPLETED", 25);      // Tamer ← Laila
  await serviceOrder("logo", "sherif", 2, 0, [], "AWAITING_PAYMENT", 1); // Sherif ← Mariam, not paid yet
  await serviceOrder("survey", "hoda", 3, 1, [], "COMPLETED", 18);     // Hoda ← Ahmed

  // ---- sandbox payments, ledger and escrow (two 50% instalments, 10% fee)
  async function pay(key, installments, escrowStatus, daysAgo) {
    const o = O[key]; const total = o.agreedAmountPiastres;
    const first = Math.ceil(total / 2), parts = [first, total - first];
    let held = 0;
    for (let i = 0; i < installments; i++) {
      const ref = `demo_${key}_${i + 1}_${uid().slice(0, 8)}`;
      const payment = await prisma.payment.create({ data: { orderId: o.id, clientId: o.clientId, amountPiastres: parts[i], installment: i + 1, status: "SUCCEEDED",
        idempotencyKey: `demo-${key}-${i + 1}`, providerRef: ref, paidAt: ago(daysAgo - i * 2), createdAt: ago(daysAgo - i * 2) } });
      await prisma.paymentTransaction.create({ data: { paymentId: payment.id, orderId: o.id, clientId: o.clientId, studentId: o.studentId, amountPiastres: parts[i], status: "COMPLETED", providerRef: ref, createdAt: ago(daysAgo - i * 2) } });
      await prisma.providerEvent.create({ data: { providerEventId: `evt_${ref}`, paymentId: payment.id, type: "charge.succeeded", receivedAt: ago(daysAgo - i * 2) } });
      await prisma.escrowEvent.create({ data: { orderId: o.id, type: i === 0 ? "FUNDED_INITIAL" : "FUNDED_FINAL", actorId: o.clientId, amountPiastres: parts[i], createdAt: ago(daysAgo - i * 2) } });
      held += parts[i];
    }
    const fee = Math.round(total * 0.1);
    const released = escrowStatus === "RELEASED";
    await prisma.escrowRecord.create({ data: { orderId: o.id, clientId: o.clientId, studentId: o.studentId, amountPiastres: released ? 0 : held, totalAmountPiastres: total, feePiastres: fee,
      status: escrowStatus, releasedAt: released ? ago(daysAgo - 6) : null, payoutPiastres: released ? total - fee : null, createdAt: ago(daysAgo) } });
    if (released) {
      await prisma.escrowEvent.create({ data: { orderId: o.id, type: "ACCEPTED", actorId: o.clientId, createdAt: ago(daysAgo - 6) } });
      await prisma.escrowEvent.create({ data: { orderId: o.id, type: "RELEASED", amountPiastres: total - fee, note: "Released to the student minus the 10% platform fee (sandbox).", createdAt: ago(daysAgo - 6) } });
    }
  }
  await pay("brand", 2, "RELEASED", 19);
  await pay("translate", 2, "RELEASED", 29);
  await pay("blog", 2, "RELEASED", 24);
  await pay("survey", 2, "RELEASED", 17);
  await pay("dashboard", 1, "HELD", 8);
  await pay("appui", 1, "HELD", 4);
  await pay("website", 1, "DISPUTED", 10);
  await prisma.escrowRecord.update({ where: { orderId: O.website.id }, data: { disputeReason: "The delivered site is missing the contact form that was in the package.", disputedAt: ago(2), disputedById: U.hoda } });
  await prisma.escrowEvent.create({ data: { orderId: O.website.id, type: "DISPUTE_OPENED", actorId: U.hoda, note: "Missing contact form", createdAt: ago(2) } });

  // ---- requirements, deliveries, revisions
  const req = (key, author, body, d) => prisma.orderRequirement.create({ data: { orderId: O[key].id, authorId: U[author], body, createdAt: ago(d) } });
  await req("brand", "nadia", "Please use green and orange. The logo must read well on delivery bags.", 19);
  await req("dashboard", "hoda", "Departments: Engineering, Business, Pharmacy, Mass Communication. Data covers 2022 to 2026.", 8);
  await req("appui", "nadia", "Our main users order on Android. Please keep the checkout to three steps.", 4);
  await req("website", "hoda", "The site should be in English with a small Arabic section on the home page.", 10);
  await req("survey", "hoda", "Compare first-year and final-year students in every chart.", 17);
  const del = (key, number, message, d) => prisma.delivery.create({ data: { orderId: O[key].id, number, message, createdAt: ago(d) } });
  await del("brand", 1, "Three logo concepts with the colour palette. Concept B is my favourite.", 15);
  await del("brand", 2, "Final logo files (SVG, PNG) and the brand guide PDF.", 12);
  await del("translate", 1, "All club pages translated into Arabic and proofread.", 24);
  await del("blog", 1, "Three articles with the keyword research sheet.", 20);
  await del("survey", 1, "Cleaned dataset, 9 charts and a two-page summary.", 12);
  await del("dashboard", 1, "Excel dashboard with department and year filters, plus a user guide.", 2);
  const w1 = await del("website", 1, "Landing page is live on the preview link. SEO setup included.", 5);
  await prisma.revisionRequest.create({ data: { orderId: O.website.id, deliveryId: w1.id, reason: "The contact form from the package is missing. Please add it.", createdAt: ago(3) } });

  // ---- reviews and rating summaries
  const rv = (key, rating, comment, status = "PUBLISHED", d = 10) => prisma.review.create({ data: { orderId: O[key].id, clientId: O[key].clientId, studentId: O[key].studentId, rating, comment, status, createdAt: ago(d) } });
  await rv("brand", 5, "Mariam understood our brand immediately. The logo looks great on the bags and in the app.", "PUBLISHED", 11);
  await rv("translate", 5, "Fast and accurate Arabic translation. Highly recommended.", "PUBLISHED", 22);
  await rv("survey", 4, "Very clear charts and a useful summary. Delivered on time.", "PUBLISHED", 10);
  const blogReview = await rv("blog", 2, "Articles were fine but this writer is a scam!!! contact me on WhatsApp for cheaper work", "PUBLISHED", 15);

  // ---- messages and read markers
  const THREADS = {
    appui: [["nadia", "Hi Salma, happy to start. Do you need our current app screenshots?"], ["salma", "Yes please. I will also send a first user flow tomorrow."],
      ["nadia", "Sent them by email to the team inbox. Thanks!"], ["salma", "Got them. First wireframes will be ready on Thursday."]],
    website: [["youssef", "The landing page is ready on the preview link."], ["hoda", "Thanks, but the contact form is missing."],
      ["youssef", "Sorry about that, I will add it with email notifications."], ["hoda", "Please also make the Arabic section larger."]],
    dashboard: [["ahmed", "I delivered the dashboard. The guide explains each filter."], ["hoda", "Looks great, I will review it with the team on Sunday."]],
    brand: [["mariam", "Here are three concepts. Which direction do you prefer?"], ["nadia", "Concept B, but a bit more orange please."], ["mariam", "Done! Final files are in delivery 2."]],
  };
  for (const [key, msgs] of Object.entries(THREADS)) {
    let seq = 0;
    for (const [from, body] of msgs) {
      seq += 1;
      await prisma.orderMessage.create({ data: { orderId: O[key].id, senderId: U[from], sequence: seq, body, requestKey: `demo-${key}-${seq}`, fingerprint: `demo-${key}-${seq}`, createdAt: ago(msgs.length - seq + 1, 2) } });
    }
    await prisma.orderMessageRead.create({ data: { orderId: O[key].id, userId: O[key].clientId, lastReadSequence: seq } });
    await prisma.orderMessageRead.create({ data: { orderId: O[key].id, userId: O[key].studentId, lastReadSequence: seq - 1 } });
  }

  // ---- notifications
  const note = (user, kind, key, eventKey, d, read = false) => prisma.notification.create({ data: { userId: U[user], kind, eventKey, orderId: key ? O[key].id : null, readAt: read ? ago(d - 1) : null, createdAt: ago(d) } });
  await note("salma", "ORDER_CREATED", "appui", `demo:order:${O.appui.id}:created`, 5, true);
  await note("salma", "MESSAGE_RECEIVED", "appui", `demo:order:${O.appui.id}:msg3`, 1);
  await note("youssef", "ORDER_UPDATED", "website", `demo:order:${O.website.id}:revision`, 3);
  await note("hoda", "ORDER_UPDATED", "dashboard", `demo:order:${O.dashboard.id}:delivered`, 2);
  await note("mariam", "ORDER_CREATED", "logo", `demo:order:${O.logo.id}:created`, 1);
  await note("nadia", "MESSAGE_RECEIVED", "brand", `demo:order:${O.brand.id}:msg3`, 12, true);
  await note("omar.s", "VERIFICATION_UPDATED", null, "demo:verification:submitted", 2);
  await note("sherif", "VERIFICATION_UPDATED", null, "demo:verification:resubmit", 3);

  // ---- identity verification (simulated evidence only) and committee cases
  const evidence = (role) => ({ simulated: true, provider: "mock", faceAndDocumentInFrame: true,
    signals: { documentCheck: "NOT_AVAILABLE", liveness: "NOT_AVAILABLE", faceMatch: "NOT_AVAILABLE" },
    ...(role === "CLIENT" ? { clientAffiliation: "EXTERNAL", affiliationMethod: "SELF_DECLARED" } : {}) });
  async function caseFor({ committee, subjectType, subjectId, summary, status, assignee, outcome, reason, createdBy, d, key }) {
    const c = await prisma.reviewCase.create({ data: { committee, subjectType, subjectId, summary, status, assigneeId: assignee ? U[assignee] : null,
      outcome: outcome ?? null, decisionReason: outcome ? reason : null, decidedById: outcome ? U[assignee] : null, resolvedAt: outcome ? ago(d - 1) : null,
      escalationReason: status === "ESCALATED" ? reason : null, escalatedAt: status === "ESCALATED" ? ago(d - 1) : null,
      dedupeKey: `demo:${key}`, createdById: createdBy ? U[createdBy] : null, createdAt: ago(d) } });
    await prisma.reviewCaseEvent.create({ data: { caseId: c.id, actorId: createdBy ? U[createdBy] : null, action: "opened", toStatus: "OPEN", reason: summary, createdAt: ago(d) } });
    if (assignee) await prisma.reviewCaseEvent.create({ data: { caseId: c.id, actorId: U[assignee], action: "assigned", fromStatus: "OPEN", toStatus: "ASSIGNED", createdAt: ago(d, -2) } });
    if (status === "ESCALATED") await prisma.reviewCaseEvent.create({ data: { caseId: c.id, actorId: U[assignee], action: "escalated", fromStatus: "ASSIGNED", toStatus: "ESCALATED", reason, createdAt: ago(d - 1) } });
    if (status === "RESOLVED") await prisma.reviewCaseEvent.create({ data: { caseId: c.id, actorId: U[assignee], action: "resolved", fromStatus: "ASSIGNED", toStatus: "RESOLVED", reason: `${outcome}: ${reason}`, createdAt: ago(d - 1) } });
    await prisma.auditEvent.create({ data: { actorId: createdBy ? U[createdBy] : U.admin, action: "case.opened", targetType: "ReviewCase", targetId: c.id, reason: summary.slice(0, 200), createdAt: ago(d) } });
    return c;
  }
  const VERIFY = [
    ["salma", "MIU_STUDENT_ID", "APPROVED", 40], ["youssef", "MIU_STUDENT_ID", "APPROVED", 40], ["mariam", "MIU_STUDENT_ID", "APPROVED", 38],
    ["ahmed", "MIU_STUDENT_ID", "APPROVED", 38], ["laila", "MIU_STUDENT_ID", "APPROVED", 37], ["nadia", "GOVERNMENT_ID", "APPROVED", 36],
    ["tamer", "GOVERNMENT_ID", "APPROVED", 36], ["hoda", "MIU_ID", "APPROVED", 35], ["omar.s", "MIU_STUDENT_ID", "PENDING", 2],
    ["sherif", "GOVERNMENT_ID", "RESUBMISSION_REQUESTED", 4],
  ];
  for (const [who, documentType, status, d] of VERIFY) {
    const role = PEOPLE.find((p) => p.key === who).role;
    const decided = status !== "PENDING";
    const vc = await prisma.verificationCase.create({ data: { userId: U[who], attempt: 1, documentType, status, consentVersion: "SIMULATED-2026-12", consentAcceptedAt: ago(d),
      evidence: evidence(role), reviewerId: decided ? U.verify : null, reviewedAt: decided ? ago(d - 1) : null,
      decisionReason: status === "RESUBMISSION_REQUESTED" ? "The document photo is blurred. Please upload a clearer image." : decided ? "Simulated check reviewed by the Verification Committee." : null,
      createdAt: ago(d) } });
    await caseFor({ committee: "VERIFICATION", subjectType: "VerificationCase", subjectId: vc.id, key: `verification:${vc.id}`,
      summary: `Identity verification, attempt 1 (${documentType}, simulated evidence)`, createdBy: who, d,
      status: decided ? "RESOLVED" : "OPEN", assignee: decided ? "verify" : null, outcome: decided ? status : null,
      reason: status === "RESUBMISSION_REQUESTED" ? "Blurred document photo." : "Approved after review." });
  }
  await caseFor({ committee: "MARKETPLACE_OPERATIONS", subjectType: "Review", subjectId: blogReview.id, key: `report:Review:${blogReview.id}`,
    summary: "Reported Review: Contains contact details and an insult", createdBy: "laila", d: 6, status: "ASSIGNED", assignee: "marketops" });
  await caseFor({ committee: "MARKETPLACE_OPERATIONS", subjectType: "Project", subjectId: PR[4].id, key: `report:Project:${PR[4].id}`,
    summary: "Reported Project: Budget looks too low for the scope", createdBy: "mariam", d: 3, status: "OPEN" });
  await caseFor({ committee: "FINANCE", subjectType: "Escrow", subjectId: O.website.id, key: `escrow:${O.website.id}`,
    summary: "Escrow dispute: delivered site is missing the contact form", createdBy: "hoda", d: 2, status: "ESCALATED", assignee: "finance",
    reason: "Needs a Super Admin decision because both parties disagree on the package scope." });
  await caseFor({ committee: "SUPPORT_DISPUTES", subjectType: "Order", subjectId: O.website.id, key: `support:${O.website.id}`,
    summary: "Client asks for help with a revision that is late", createdBy: "hoda", d: 1, status: "OPEN" });
  await caseFor({ committee: "AI_QUALITY", subjectType: "Service", subjectId: S[1].id, key: `ai:${S[1].id}`,
    summary: "Check the recommendation explanation shown for this service", createdBy: "aiquality", d: 4, status: "RESOLVED", assignee: "aiquality",
    outcome: "NO_ACTION", reason: "The matched skills shown to the client were correct." });

  // ---- a few account audit events for the Super Admin audit search
  for (const [who, action, d] of [["salma", "profile.updated", 7], ["youssef", "password.changed", 9], ["nadia", "profile.updated", 6], ["hoda", "session.revoked", 3]]) {
    await prisma.auditEvent.create({ data: { actorId: U[who], action, targetType: "ACCOUNT", targetId: U[who], createdAt: ago(d) } });
  }
  return { users: PEOPLE.length, services: S.length, projects: PR.length, proposals: PP.length, orders: Object.keys(O).length };
}

async function main() {
  const removeOnly = process.argv.includes("--remove");
  if (!removeOnly && !process.argv.includes("--yes")) {
    console.log("This writes fictional demo data to the database in backend/.env.\nRun again with --yes to continue, or --remove to delete the demo data.");
    return;
  }
  const host = assertTarget();
  const prisma = require("../src/config/prisma");
  try {
    console.log(`Database host: ${host}`);
    const removed = await removeDemo(prisma);
    console.log(removed ? `Removed earlier demo data (${removed} demo accounts).` : "No earlier demo data found.");
    if (removeOnly) return;
    const made = await createDemo(prisma);
    console.log("Demo data created:", made);
    console.log(`All demo accounts use the password ${DEMO_PASSWORD}`);
    for (const p of PEOPLE) console.log(`  ${p.role.padEnd(9)} ${(p.committee ?? "").padEnd(22)} ${p.email}`);
  } catch (error) {
    console.error("Demo seed failed:", error.code ?? "", error.message);
    process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
}

if (require.main === module) main();
module.exports = { PEOPLE, DEMO_DOMAIN, DEMO_PASSWORD, removeDemo, createDemo };
