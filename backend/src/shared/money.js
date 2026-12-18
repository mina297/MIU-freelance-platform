// Centralised EGP conversion. The proposed storage unit is integer piastres
// (1 EGP = 100 piastres); the API exposes EGP with at most two decimals.
const MAX_PIASTRES = 2147483647; // PostgreSQL INTEGER upper bound.

// Accepts a number or numeric string with up to two decimals. Returns integer
// piastres, or null when the value is not a valid positive amount (zero is valid
// only with allowZero, e.g. a free extra).
function egpToPiastres(value, { allowZero = false } = {}) {
  const text = String(value ?? "").trim();
  if (!/^\d+(\.\d{1,2})?$/.test(text)) return null;
  const [whole, fraction = ""] = text.split(".");
  const piastres = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  if (!Number.isSafeInteger(piastres) || (allowZero ? piastres < 0 : piastres <= 0) || piastres > MAX_PIASTRES) return null;
  return piastres;
}

function piastresToEgp(piastres) {
  return piastres === null || piastres === undefined ? null : piastres / 100;
}

module.exports = { MAX_PIASTRES, egpToPiastres, piastresToEgp };
