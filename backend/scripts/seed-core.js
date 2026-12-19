// Small, realistic core demo data: main accounts, profiles, a few projects and services.
//   node scripts/seed-core.js --yes      replace demo data with the small set
//   node scripts/seed-demo.js --remove   remove it (same @demo.miu.test accounts)
// Fictional people only. Payments are sandbox records: no money moves.
require("dotenv").config({ quiet: true });
const { hashPassword } = require("../src/features/auth/passwords");
const { removeDemo, DEMO_DOMAIN, DEMO_PASSWORD } = require("./seed-demo");

const DAY = 86400000;
const ago = (d) => new Date(Date.now() - d * DAY);
const ahead = (d) => new Date(Date.now() + d * DAY);
const egp = (n) => Math.round(n * 100);

const PEOPLE = [
  ["admin", "Hany", "Mostafa", "ADMIN"],
  ["verify", "Rania", "Saad", "COMMITTEE", "VERIFICATION"],
  ["marketops", "Karim", "Fawzy", "COMMITTEE", "MARKETPLACE_OPERATIONS"],
  ["finance", "Dina", "Lotfy", "COMMITTEE", "FINANCE"],
  ["support", "Omar", "Galal", "COMMITTEE", "SUPPORT_DISPUTES"],
  ["aiquality", "Nour", "Hamdy", "COMMITTEE", "AI_QUALITY"],
  ["salma", "Salma", "Farid", "STUDENT", null, {
    headline: "UI/UX designer · Figma and design systems", location: "Cairo, Egypt", rateEGP: "350",
    shortBio: "Third-year MIU computer science student designing clean, accessible interfaces.",
    about: "I turn ideas into clickable Figma prototypes and tidy design systems for startups and student clubs.",
    skills: ["Figma", "UI Design", "Responsive Design"], languages: ["Arabic", "English"] }],
  ["youssef", "Youssef", "Adel", "STUDENT", null, {
    headline: "Full-stack web developer · React and Node.js", location: "Giza, Egypt", rateEGP: "450",
    shortBio: "Fourth-year MIU student building fast React front ends and Node.js APIs.",
    about: "I build responsive websites and dashboards end to end, with clean, tested code.",
    skills: ["React", "Node.js", "Responsive Design"], languages: ["Arabic", "English"] }],
  ["nadia", "Nadia", "Fouad", "CLIENT", null, {
    headline: "Founder, Nile Bites (food delivery startup)", location: "Cairo, Egypt",
    shortBio: "Small startup hiring talented students for design and web work.", skills: [], languages: ["Arabic", "English"] }],
  ["hoda", "Hoda", "Ismail", "CLIENT", null, {
    headline: "MIU research unit", location: "Cairo, Egypt",
    shortBio: "Needs help with dashboards and report design for research projects.", skills: [], languages: ["Arabic", "English"] }],
];

async function createCore(prisma) {
  for (const c of [["web_development", "Web Development"], ["graphic_design", "Graphic Design"]])
    await prisma.category.upsert({ where: { id: c[0] }, update: {}, create: { id: c[0], label: c[1] } });
  for (const s of [["react", "React"], ["figma", "Figma"], ["responsive_design", "Responsive Design"], ["node_js", "Node.js"], ["ui_design", "UI Design"]])
    await prisma.skill.upsert({ where: { id: s[0] }, update: {}, create: { id: s[0], label: s[1] } });

  const passwordHash = await hashPassword(DEMO_PASSWORD);
  const U = {};
  for (const [key, firstName, lastName, role, committee, profile] of PEOPLE) {
    const u = await prisma.user.create({ data: { firstName, lastName, email: `${key}${DEMO_DOMAIN}`, role, passwordHash,
      verificationStatus: "APPROVED", country: "Egypt", termsAcceptedAt: ago(30), createdAt: ago(30) } });
    U[key] = u.id;
    if (profile) await prisma.profile.create({ data: { userId: u.id, isPublic: true, data: profile } });
    if (committee) await prisma.committeeAccount.create({ data: { userId: u.id, committee, createdById: U.admin } });
  }

  // Services: one per student, three packages each
  const svc = async (owner, title, categoryId, skills, description, pk) => prisma.service.create({ data: {
    studentId: U[owner], title, description, categoryId, status: "PUBLISHED", publishedAt: ago(20),
    startingPricePiastres: egp(pk[0][2]), startingDeliveryDays: pk[0][3], skills: { connect: skills.map((id) => ({ id })) },
    packages: { create: pk.map(([name, d, p, days], i) => ({ name, description: d, includedFeatures: d.split(", "), pricePiastres: egp(p), deliveryDays: days, position: i })) },
    extras: { create: [{ title: "Express delivery", description: "Delivered 2 days sooner", additionalPricePiastres: egp(500), additionalDays: 0, position: 0 }] },
  }, include: { packages: true } });
  const s1 = await svc("salma", "I will design a modern mobile app UI in Figma", "graphic_design", ["figma", "ui_design"],
    "Clean, accessible app screens with a reusable component library and a clickable prototype.",
    [["Basic", "5 screens, one revision", 1500, 4], ["Standard", "10 screens, prototype, two revisions", 2800, 7], ["Premium", "20 screens, design system, unlimited revisions", 5000, 12]]);
  await svc("youssef", "I will build a responsive React website for your business", "web_development", ["react", "node_js", "responsive_design"],
    "A fast, mobile-friendly website built with React, ready to deploy.",
    [["Basic", "Landing page, up to 3 sections", 2000, 5], ["Standard", "Up to 5 pages, contact form", 4500, 10], ["Premium", "Full site, admin dashboard", 9000, 18]]);

  // Projects with proposals
  const proj = (owner, title, categoryId, skills, budget, description) => prisma.project.create({ data: {
    clientId: U[owner], title, description, scope: description, deliverables: ["Final files", "Short handover notes"], categoryId,
    status: "OPEN", budgetPiastres: egp(budget), deadline: ahead(20), publishedAt: ago(7), skills: { connect: skills.map((id) => ({ id })) } } });
  const p1 = await proj("nadia", "Redesign the Nile Bites mobile ordering app", "graphic_design", ["figma", "ui_design"], 6000,
    "Our food delivery app feels dated. We need a fresh, accessible UI for the ordering flow.");
  const p2 = await proj("nadia", "Landing page for our new catering service", "web_development", ["react", "responsive_design"], 4000,
    "A one-page website that explains the catering service and collects orders.");
  await proj("hoda", "Research dashboard for the MIU research unit", "web_development", ["react"], 3500,
    "Track publications and grants per department in one web dashboard.");
  await prisma.proposal.create({ data: { projectId: p1.id, studentId: U.salma, pricePiastres: egp(5500), deliveryDays: 18, status: "SHORTLISTED",
    coverMessage: "I have designed two food ordering apps for campus clubs. I will start with user flows, then screens and a prototype." } });
  await prisma.proposal.create({ data: { projectId: p2.id, studentId: U.youssef, pricePiastres: egp(3800), deliveryDays: 10, status: "SUBMITTED",
    coverMessage: "I will build the landing page in React with an order form that emails you each request." } });

  // One active service order so the order pages are not empty
  const pkg = s1.packages.find((p) => p.position === 1);
  await prisma.order.create({ data: { source: "SERVICE", clientId: U.hoda, studentId: U.salma, serviceId: s1.id, servicePackageId: pkg.id,
    agreedAmountPiastres: pkg.pricePiastres, deliveryDays: pkg.deliveryDays, status: "AWAITING_PAYMENT", requestKey: "demo-core-1", requestFingerprint: "demo-core-1",
    terms: { type: "service", service: { id: s1.id }, package: { id: pkg.id, name: pkg.name, description: pkg.description, includedFeatures: pkg.includedFeatures,
      pricePiastres: pkg.pricePiastres, deliveryDays: pkg.deliveryDays }, extras: [], totalPiastres: pkg.pricePiastres, deliveryDays: pkg.deliveryDays } } });
}

async function main() {
  if (!process.argv.includes("--yes")) return console.log("Run with --yes to write the small demo set to the database in backend/.env.");
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not set in backend/.env.");
  const prisma = require("../src/config/prisma");
  try {
    console.log(`Database host: ${new URL(process.env.DATABASE_URL).hostname}`);
    await removeDemo(prisma);
    await createCore(prisma);
    console.log(`Done. Password for every account: ${DEMO_PASSWORD}`);
    for (const p of PEOPLE) console.log(`  ${p[3].padEnd(9)} ${p[0]}${DEMO_DOMAIN}`);
  } catch (e) {
    console.error("Seed failed:", e.code ?? "", e.message);
    process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
}
main();
