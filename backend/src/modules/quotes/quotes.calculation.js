const { AppError } = require("../../shared/errors");
const { MAX_PIASTRES, piastresToEgp } = require("../../shared/money");

const MAX_DAYS = 2147483647; // PostgreSQL INTEGER upper bound.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_EXTRAS = 50;

function invalid(errors) {
  return new AppError(400, "VALIDATION_ERROR", "Please review the submitted information.", errors);
}

// Reads only packageId and extraIds. Any totals, prices or days sent by the browser are
// ignored: the server recalculates everything from the stored terms.
function parseSelection(body) {
  const input = body && typeof body === "object" && !Array.isArray(body) ? body : {};
  const errors = [];
  const { packageId } = input;
  const extraIds = input.extraIds === undefined ? [] : input.extraIds;

  if (typeof packageId !== "string" || !UUID.test(packageId)) errors.push({ field: "packageId", message: "Choose a package." });
  if (
    !Array.isArray(extraIds) || extraIds.length > MAX_EXTRAS ||
    extraIds.some((id) => typeof id !== "string" || !UUID.test(id)) ||
    new Set(extraIds).size !== extraIds.length
  ) errors.push({ field: "extraIds", message: "Choose each extra at most once." });
  if (errors.length) throw invalid(errors);
  return { packageId, extraIds };
}

// Pure calculation over the stored terms of a published service (integer piastres).
// A selection that references a package or extra that is archived or belongs to another
// service is stale (409), not malformed (400).
function calculateQuote(service, selection) {
  const pkg = service.packages.find((p) => p.id === selection.packageId);
  const extras = selection.extraIds.map((id) => service.extras.find((e) => e.id === id));
  const stale = [
    ...(pkg ? [] : [{ field: "packageId", message: "This package is no longer available." }]),
    ...selection.extraIds.flatMap((id, i) => (extras[i] ? [] : [{ field: "extraIds", message: `Extra ${id} is no longer available.` }])),
  ];
  if (stale.length) throw new AppError(409, "STALE_SELECTION", "The service terms changed. Review the current terms and try again.", stale);

  const totalPiastres = pkg.pricePiastres + extras.reduce((sum, e) => sum + e.additionalPricePiastres, 0);
  if (totalPiastres > MAX_PIASTRES) throw new AppError(422, "QUOTE_TOO_LARGE", "The selected terms exceed the supported total.");
  const deliveryDays = pkg.deliveryDays + extras.reduce((sum, e) => sum + e.additionalDays, 0);
  if (deliveryDays > MAX_DAYS) throw new AppError(422, "QUOTE_TOO_LARGE", "The selected terms exceed the supported delivery time.");

  return { serviceId: service.id, providerId: service.studentId, package: pkg, extras, totalPiastres, deliveryDays };
}

function serializeQuote(quote, now) {
  return {
    serviceId: quote.serviceId,
    package: {
      id: quote.package.id, name: quote.package.name, description: quote.package.description,
      includedFeatures: quote.package.includedFeatures, priceEGP: piastresToEgp(quote.package.pricePiastres),
      deliveryDays: quote.package.deliveryDays,
    },
    extras: quote.extras.map((e) => ({
      id: e.id, title: e.title, description: e.description,
      additionalPriceEGP: piastresToEgp(e.additionalPricePiastres), additionalDays: e.additionalDays,
    })),
    totalEGP: piastresToEgp(quote.totalPiastres),
    deliveryDays: quote.deliveryDays,
    calculatedAt: now,
  };
}

module.exports = { parseSelection, calculateQuote, serializeQuote };
