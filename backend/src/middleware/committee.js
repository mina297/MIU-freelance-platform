const { AppError } = require("../shared/errors");

// Committee-scoped access. A committee member is a COMMITTEE user whose CommitteeAccount
// names exactly one committee. If the session already carries req.user.committee (M1's
// session may add it later) that value is used; otherwise the account is looked up.
// TODO: sync with M1 - drop the lookup once the session contract includes the committee.
function createRequireCommittee(findAccount) {
  return (...committees) => async (req, res, next) => {
    try {
      if (req.user?.role !== "COMMITTEE") throw new AppError(403, "FORBIDDEN", "You do not have access to this resource.");
      const committee = req.user.committee ?? (await findAccount(req.user.id))?.committee;
      if (!committees.includes(committee)) throw new AppError(403, "FORBIDDEN", "You do not have access to this resource.");
      req.user = { ...req.user, committee };
      next();
    } catch (error) {
      next(error);
    }
  };
}

module.exports = { createRequireCommittee };
