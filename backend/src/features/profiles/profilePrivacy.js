const { isPubliclyVisible } = require("./publicSummary");
const RECENT_ACTIVITY_MS = 5 * 60 * 1000;
function publicPolicy(user) {
  const privacy = user?.profile?.data?.settings?.privacy ?? {};
  const visible = isPubliclyVisible(user);
  return {
    searchIndexable: visible && privacy.searchEngines === true,
    allowClientMessages: visible && user.role === "STUDENT" && privacy.clientMessages !== false,
  };
}
function setProfileRobots(res, indexable = false) {
  res.set("X-Robots-Tag", indexable ? "index, follow" : "noindex, nofollow, noarchive");
}
async function publicPresence(prisma, user, now = new Date()) {
  const privacy = user.profile?.data?.settings?.privacy ?? {};
  const presence = {};
  const work = [];
  if (privacy.showOnline !== false) work.push(prisma.session.aggregate({
    where: { userId: user.id, revokedAt: null, expiresAt: { gt: now }, lastSeenAt: { gt: new Date(now.getTime() - RECENT_ACTIVITY_MS) } },
    _max: { lastSeenAt: true },
  }).then(result => { presence.online = !!result._max.lastSeenAt; }));
  if (privacy.showLastActive === true) work.push(prisma.session.aggregate({
    where: { userId: user.id }, _max: { lastSeenAt: true },
  }).then(result => { presence.lastActiveAt = result._max.lastSeenAt?.toISOString() ?? null; }));
  await Promise.all(work);
  return presence;
}
// Task 6 can use this guard before opening a new client-to-student conversation.
async function canContactStudent(prisma, actor, targetId) {
  if (actor?.role !== "CLIENT" || actor.accountStatus !== "ACTIVE" || actor.id === targetId) return false;
  const user = await prisma.user.findUnique({ where: { id: targetId }, select: { id: true, role: true, accountStatus: true, profile: { select: { isPublic: true, data: true } } } });
  return publicPolicy(user).allowClientMessages;
}
module.exports = { publicPolicy, publicPresence, setProfileRobots, canContactStudent, RECENT_ACTIVITY_MS };
