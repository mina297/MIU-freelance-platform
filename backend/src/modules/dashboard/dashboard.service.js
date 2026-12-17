const { piastresToEgp } = require("../../shared/money");

// Every enum value is listed so the response always has a stable shape, with 0 for
// states nobody is in. Keep in step with prisma/schema.prisma.
const STATUSES = {
  project: ["DRAFT", "OPEN", "UNDER_REVIEW", "SELECTED", "CLOSED", "CANCELLED"],
  proposal: ["SUBMITTED", "SHORTLISTED", "ACCEPTED", "REJECTED", "WITHDRAWN"],
  service: ["DRAFT", "PUBLISHED", "PAUSED"],
  role: ["STUDENT", "CLIENT", "ADMIN", "COMMITTEE"],
  accountStatus: ["ACTIVE", "SUSPENDED", "BANNED", "DEACTIVATED"],
  committee: ["VERIFICATION", "MARKETPLACE_OPERATIONS", "FINANCE", "SUPPORT_DISPUTES", "AI_QUALITY"],
  verificationStatus: ["PENDING", "APPROVED", "REJECTED", "RESUBMISSION_REQUESTED", "ESCALATED"],
};

const RECENT_LIMIT = 5;

// Sections whose data source does not exist yet. They are reported instead of
// returning invented numbers, so the UI can show them as "not available yet".
const PENDING_FINANCE = ["orders", "payments", "earnings", "escrow"];

function countsBy(rows, key, values) {
  const counts = Object.fromEntries(values.map((value) => [value, 0]));
  for (const row of rows) counts[row[key]] = row._count._all;
  return counts;
}

const total = (counts) => Object.values(counts).reduce((sum, n) => sum + n, 0);

// Read-only dashboard summaries. Client and student queries are always filtered by
// the caller's own id taken from the session, never from the request.
function createDashboardService({ prisma, now = () => new Date() }) {
  const group = (model, by, where) => prisma[model].groupBy({ by: [by], where, _count: { _all: true } });

  return {
    async clientSummary(user) {
      const [projectRows, proposalRows, recent] = await Promise.all([
        group("project", "status", { clientId: user.id }),
        group("proposal", "status", { project: { clientId: user.id } }),
        prisma.project.findMany({
          where: { clientId: user.id },
          orderBy: { updatedAt: "desc" },
          take: RECENT_LIMIT,
          select: { id: true, title: true, status: true, budgetPiastres: true, updatedAt: true },
        }),
      ]);
      const projects = countsBy(projectRows, "status", STATUSES.project);
      const proposals = countsBy(proposalRows, "status", STATUSES.proposal);
      return {
        generatedAt: now(),
        projects: { total: total(projects), byStatus: projects },
        proposalsReceived: { total: total(proposals), byStatus: proposals },
        recentProjects: recent.map((p) => ({ id: p.id, title: p.title, status: p.status, budgetEGP: piastresToEgp(p.budgetPiastres), updatedAt: p.updatedAt })),
        pending: PENDING_FINANCE,
      };
    },

    async studentSummary(user) {
      const [proposalRows, serviceRows, recent] = await Promise.all([
        group("proposal", "status", { studentId: user.id }),
        group("service", "status", { studentId: user.id }),
        prisma.proposal.findMany({
          where: { studentId: user.id },
          orderBy: { updatedAt: "desc" },
          take: RECENT_LIMIT,
          select: { id: true, projectId: true, status: true, pricePiastres: true, updatedAt: true, project: { select: { title: true } } },
        }),
      ]);
      const proposals = countsBy(proposalRows, "status", STATUSES.proposal);
      const services = countsBy(serviceRows, "status", STATUSES.service);
      return {
        generatedAt: now(),
        proposals: { total: total(proposals), byStatus: proposals },
        services: { total: total(services), byStatus: services },
        recentProposals: recent.map((p) => ({ id: p.id, projectId: p.projectId, projectTitle: p.project?.title ?? "", status: p.status, priceEGP: piastresToEgp(p.pricePiastres), updatedAt: p.updatedAt })),
        pending: PENDING_FINANCE,
      };
    },

    // Aggregate counts only: no user lists, emails or evidence.
    async adminSummary() {
      const [roles, accounts, verification, projectRows, proposalRows, serviceRows, committeeRows, auditTotal, recentAudit] = await Promise.all([
        group("user", "role"),
        group("user", "accountStatus"),
        group("user", "verificationStatus"),
        group("project", "status"),
        group("proposal", "status"),
        group("service", "status"),
        group("committeeAccount", "committee"),
        prisma.auditEvent.count({}),
        prisma.auditEvent.findMany({
          orderBy: { createdAt: "desc" },
          take: RECENT_LIMIT,
          select: { id: true, actorId: true, action: true, targetType: true, targetId: true, outcome: true, createdAt: true },
        }),
      ]);
      const committees = countsBy(committeeRows, "committee", STATUSES.committee);
      const byRole = countsBy(roles, "role", STATUSES.role);
      const projects = countsBy(projectRows, "status", STATUSES.project);
      const proposals = countsBy(proposalRows, "status", STATUSES.proposal);
      const services = countsBy(serviceRows, "status", STATUSES.service);
      return {
        generatedAt: now(),
        users: {
          total: total(byRole),
          byRole,
          byAccountStatus: countsBy(accounts, "accountStatus", STATUSES.accountStatus),
          byVerificationStatus: countsBy(verification, "verificationStatus", STATUSES.verificationStatus),
        },
        projects: { total: total(projects), byStatus: projects },
        proposals: { total: total(proposals), byStatus: proposals },
        services: { total: total(services), byStatus: services },
        committeeAccounts: { total: total(committees), byCommittee: committees },
        audit: { total: auditTotal, recent: recentAudit },
        pending: PENDING_FINANCE,
      };
    },
  };
}

module.exports = { createDashboardService };
