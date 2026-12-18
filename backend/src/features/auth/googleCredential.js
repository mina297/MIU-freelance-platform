const { createRemoteJWKSet, jwtVerify } = require("jose");

const ISSUERS = ["https://accounts.google.com", "accounts.google.com"];
const keys = createRemoteJWKSet(new URL("https://www.googleapis.com/oauth2/v3/certs"));

// Verifies a Google ID token (signature, issuer, audience, expiry) and returns
// only the claims this application needs. Never log or return the credential.
async function verifyGoogleCredential(credential, clientId, { verify = jwtVerify, jwks = keys } = {}) {
  if (typeof credential !== "string" || credential.length < 20 || credential.length > 4096 ||
      typeof clientId !== "string" || !clientId) return null;
  try {
    const { payload } = await verify(credential, jwks, { issuer: ISSUERS, audience: clientId, algorithms: ["RS256"] });
    if (typeof payload.sub !== "string" || !payload.sub || payload.sub.length > 255 ||
        typeof payload.email !== "string" || payload.email_verified !== true) return null;
    const email = payload.email.trim().toLowerCase();
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/.test(email)) return null;
    const text = value => (typeof value === "string" ? value.trim() : "");
    const fullName = text(payload.name);
    const [firstGuess, ...rest] = fullName.split(/\s+/).filter(Boolean);
    const firstName = (text(payload.given_name) || firstGuess || email.split("@")[0]).slice(0, 100);
    const lastName = (text(payload.family_name) || rest.join(" ") || firstName).slice(0, 100);
    return { subject: payload.sub, email, firstName, lastName };
  } catch {
    return null;
  }
}

module.exports = { verifyGoogleCredential };
