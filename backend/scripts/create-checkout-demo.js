// Explicitly requested demonstration fixture. Never changes existing user roles,
// verification states or service prices. Repeated runs reuse the same fixture.
const { randomBytes } = require("node:crypto");
const prisma = require("../src/config/prisma");
const { hashPassword } = require("../src/features/auth/passwords");
const { createServicesService } = require("../src/modules/services/services.service");
const { splitInstallments } = require("../src/modules/payments/escrowPolicy");

async function main() {
  const email = "stripe-checkout-demo-student@example.test";
  let provider = await prisma.user.findUnique({ where: { email } });
  if (!provider) provider = await prisma.user.create({ data: {
    firstName: "Demo", lastName: "Provider (fictional)", email,
    passwordHash: await hashPassword(randomBytes(32).toString("hex")), role: "STUDENT",
  } });
  if (provider.role !== "STUDENT" || provider.accountStatus !== "ACTIVE") throw new Error("The existing fixture account cannot publish.");
  const title = "Stripe checkout demo - test service";
  const service = createServicesService({ prisma, canPublish: user => user.role === "STUDENT" && user.accountStatus === "ACTIVE" });
  let listing = await prisma.service.findFirst({ where: { studentId: provider.id, title } });
  if (!listing) {
    const category = await prisma.category.findFirst({ where: { id: "web-development" } }) || await prisma.category.findFirst();
    const skill = await prisma.skill.findFirst({ where: { id: "react" } }) || await prisma.skill.findFirst();
    if (!category || !skill) throw new Error("Marketplace taxonomy must exist first.");
    listing = await service.createDraft(provider, {
      title,
      description: "Fictional service for the requested Stripe sandbox checkout demonstration. No real work, delivery or financial obligation is created by this sample.",
      categoryId: category.id, skillIds: [skill.id],
      packages: [{ name: "Demo package", description: "Preview the digital-service order and Stripe test checkout with a fictional provider.",
        includedFeatures: ["Fictional digital-service order", "Stripe sandbox checkout preview"], priceEGP: 200, deliveryDays: 1 }],
      extras: [],
    });
  }
  const published = await service.publish(provider, listing.id);
  console.log(JSON.stringify({ serviceId: published.id, title: published.title, priceEGP: published.startingPriceEGP,
    firstInstallmentEGP: splitInstallments(Math.round(published.startingPriceEGP * 100)).initialPiastres / 100,
    fictional: true, orderCreated: false }));
}
main().catch(error => { console.error(`Demo fixture setup failed (${error.code || error.name}).`); process.exitCode = 1; })
  .finally(() => prisma.$disconnect());
