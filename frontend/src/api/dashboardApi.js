// Dashboard summaries computed by the backend from the database (never from the browser).
import { apiRequest } from "./apiClient.js";

const UNUSABLE = { ok: false, status: 0, reason: "unavailable", code: null, message: null, details: [] };
const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const hasCounts = (value) => isObject(value) && Number.isFinite(value.total) && isObject(value.byStatus);

const REQUIRED = {
  client: (d) => hasCounts(d.projects) && hasCounts(d.proposalsReceived) && hasCounts(d.orders) && isObject(d.payments) && Array.isArray(d.recentProjects),
  student: (d) => hasCounts(d.proposals) && hasCounts(d.services) && hasCounts(d.orders) && isObject(d.earnings) && Array.isArray(d.recentProposals),
  admin: (d) => isObject(d.users) && hasCounts(d.orders) && isObject(d.finance) && isObject(d.finance.escrow),
};

async function load(role, path, options) {
  const result = await apiRequest(path, options);
  if (!result.ok) return result;
  return isObject(result.data) && REQUIRED[role](result.data) ? { ok: true, summary: result.data } : UNUSABLE;
}

export const getClientDashboard = (options) => load("client", "/client/dashboard", options);
export const getStudentDashboard = (options) => load("student", "/student/dashboard", options);
export const getAdminDashboard = (options) => load("admin", "/admin/dashboard", options);
