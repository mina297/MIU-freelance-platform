const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const active = user => !!user && user.accountStatus === "ACTIVE";
function requireRoles(...roles) {
  return (req, res, next) => active(req.auth?.user) && roles.includes(req.auth.user.role)
    ? next() : res.status(403).json({ ok: false, errors: { form: "Access denied." } });
}
const owns = (user, ownerId) => active(user) && user.id === ownerId;
module.exports = { UUID, requireRoles, owns };
