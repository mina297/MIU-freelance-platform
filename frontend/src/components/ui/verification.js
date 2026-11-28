import { mockUsers } from "../../data/fixtures/users.js";

const approvedIds = new Set(
  mockUsers
    .filter((user) => user.verificationStatus === "approved")
    .map((user) => user.id),
);

/** True when a company account has passed verification review. */
export function isVerifiedCompany(clientId) {
  return approvedIds.has(clientId);
}
