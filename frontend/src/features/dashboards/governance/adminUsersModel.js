// View model for the Super Admin's user directory. Rows are exactly what GET /admin/users sends.
export const ADMIN_USER_ROLES = [
  { value: "", label: "All" },
  { value: "STUDENT", label: "Student" },
  { value: "CLIENT", label: "Client" },
  { value: "COMMITTEE", label: "Committee" },
  { value: "ADMIN", label: "Super Admin" },
];

export const ADMIN_USER_STATUSES = [
  { value: "", label: "All" },
  { value: "ACTIVE", label: "Active" },
  { value: "SUSPENDED", label: "Suspended" },
  { value: "BANNED", label: "Banned" },
  { value: "DEACTIVATED", label: "Deactivated" },
];

export const verificationLabels = {
  PENDING: "Pending",
  APPROVED: "Approved",
  REJECTED: "Rejected",
  RESUBMISSION_REQUESTED: "Resubmission requested",
  ESCALATED: "Escalated",
};

const roleValues = ADMIN_USER_ROLES.map((entry) => entry.value).filter(Boolean);
const statusValues = ADMIN_USER_STATUSES.map((entry) => entry.value).filter(Boolean);

/** One directory row, or null when the server data is not usable. */
export function parseAdminUserRow(row) {
  if (!row || typeof row !== "object") return null;
  if (typeof row.id !== "string" || !row.id) return null;
  if (typeof row.email !== "string" || !row.email) return null;
  if (!roleValues.includes(row.role) || !statusValues.includes(row.accountStatus)) return null;
  return {
    id: row.id,
    name: typeof row.name === "string" && row.name ? row.name : row.email,
    email: row.email,
    role: row.role,
    accountStatus: row.accountStatus,
    verificationStatus: Object.hasOwn(verificationLabels, row.verificationStatus) ? row.verificationStatus : null,
    createdAt: typeof row.createdAt === "string" ? row.createdAt : null,
  };
}

const label = (options, value) => options.find((entry) => entry.value === value)?.label ?? value;
export const roleLabel = (role) => label(ADMIN_USER_ROLES, role);
export const statusLabel = (status) => label(ADMIN_USER_STATUSES, status);

/**
 * What the Super Admin may do to an account, matching the server rules: Super Admin
 * accounts, banned accounts (final) and deactivated accounts (the user own choice) have no actions.
 */
export function statusActions(row) {
  if (!row || row.role === "ADMIN") return [];
  if (row.accountStatus === "ACTIVE") return [{ status: "SUSPENDED", label: "Suspend" }, { status: "BANNED", label: "Ban" }];
  if (row.accountStatus === "SUSPENDED") return [{ status: "ACTIVE", label: "Restore" }, { status: "BANNED", label: "Ban" }];
  return [];
}
