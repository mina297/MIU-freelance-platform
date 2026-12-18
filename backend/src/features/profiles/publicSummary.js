const { UUID } = require("../../shared/authorization");

// The single privacy rule for anything shown to visitors: the account is active, is a
// Student or Client, and its owner published the profile. Both the public profile route
// and the student summary use it, so the rule cannot drift between them.
function isPubliclyVisible(user) {
  return !!user && user.accountStatus === "ACTIVE" &&
    ["STUDENT", "CLIENT"].includes(user.role) && user.profile?.isPublic === true;
}

const text = (value, max) => (typeof value === "string" ? value.trim().slice(0, max) : "");
const list = (value, max) => (Array.isArray(value)
  ? value.filter(item => typeof item === "string" && item.trim()).slice(0, max).map(item => item.trim().slice(0, 80))
  : []);

// Minimal approved public fields of a published student, or null when none exist.
// An allowlist (not a copy of stored data) so a future profile field stays private
// until it is deliberately added here. Never includes email, country, status,
// version, links, rate, or anything about unpublished profiles.
async function getPublicStudentSummary(prisma, id) {
  if (typeof id !== "string" || !UUID.test(id)) return null;
  const user = await prisma.user.findUnique({
    where: { id },
    select: { id: true, firstName: true, lastName: true, role: true, accountStatus: true,
      verificationStatus: true, profile: { select: { isPublic: true, data: true } } },
  });
  if (!isPubliclyVisible(user) || user.role !== "STUDENT") return null;
  const data = user.profile.data && typeof user.profile.data === "object" ? user.profile.data : {};
  return {
    id: user.id,
    displayName: `${user.firstName} ${user.lastName}`.trim(),
    headline: text(data.headline, 120),
    shortBio: text(data.shortBio, 500),
    location: text(data.location, 120),
    skills: list(data.skills, 30),
    languages: list(data.languages, 30),
    verified: user.verificationStatus === "APPROVED",
  };
}

module.exports = { getPublicStudentSummary, isPubliclyVisible };
