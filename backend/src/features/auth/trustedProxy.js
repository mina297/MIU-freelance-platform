const { isIP } = require("node:net");
// Exact proxy addresses/CIDRs only, never true, hop counts or arbitrary headers.
function trustedProxySetting(value) {
  if (!value?.trim()) return false;
  const entries = value.split(",").map(part => part.trim());
  for (const entry of entries) {
    const [address, prefix, extra] = entry.split("/");
    const family = isIP(address);
    if (!family || extra || (prefix !== undefined && (!/^\d+$/.test(prefix) || Number(prefix) < 1 || Number(prefix) > (family === 4 ? 32 : 128))))
      throw new Error("AUTH_TRUSTED_PROXIES must list explicit IP addresses or nonzero CIDRs.");
  }
  return entries;
}
module.exports = { trustedProxySetting };
