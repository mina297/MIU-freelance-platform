// Public display of a person's name: first name and last initial ("Mina Z."), so public
// pages never show a full surname. Returns null when no name is known.
function publicName(fullName) {
  const parts = (fullName || "").trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return null;
  return parts.length === 1 ? parts[0] : `${parts[0]} ${parts[parts.length - 1][0]}.`;
}

// Temporary adapter until M1's accounts module offers a users service: reads only first
// and last name, never email, role or verification data. getPrisma is called on use so
// importing a module never needs DATABASE_URL.
function createDisplayNames(getPrisma) {
  return {
    async getDisplayNames(ids) {
      if (!ids.length) return new Map();
      const rows = await getPrisma().user.findMany({ where: { id: { in: ids } }, select: { id: true, firstName: true, lastName: true } });
      return new Map(rows.map((row) => [row.id, `${row.firstName} ${row.lastName}`.trim()]));
    },
    // Ids whose public student profile opens: the same rule as isPubliclyVisible in
    // features/profiles/publicSummary.js (active student with a published profile).
    async getPublicStudentIds(ids) {
      if (!ids.length) return new Set();
      const rows = await getPrisma().user.findMany({
        where: { id: { in: ids }, role: "STUDENT", accountStatus: "ACTIVE", profile: { is: { isPublic: true } } },
        select: { id: true },
      });
      return new Set(rows.map((row) => row.id));
    },
  };
}

module.exports = { publicName, createDisplayNames };
