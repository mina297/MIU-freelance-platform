// Projects and proposals (M2). Clients post briefs; students send one proposal per
// project; the client shortlists, rejects or accepts (accepting creates the order).
import { apiRequest, withQuery } from "./apiClient.js";

const id = (value) => encodeURIComponent(String(value ?? "").trim());
const UNUSABLE = { ok: false, status: 0, reason: "unavailable", code: null, message: null, details: [] };
const NOT_FOUND = { ok: false, status: 404, reason: "not_found", code: null, message: null, details: [] };
const PAGE_SIZE = 50; // The backend's maximum page size.
const MAX_PAGES = 20;
const lower = (value) => String(value ?? "").toLowerCase();

/** Backend project → the shape the project pages render (lower-case status). */
export function toProject(project) {
  if (!project || typeof project !== "object" || typeof project.id !== "string") return null;
  return {
    id: project.id,
    clientId: project.clientId ?? null,
    title: project.title ?? "",
    description: project.description ?? "",
    scope: project.scope ?? "",
    deliverables: Array.isArray(project.deliverables) ? project.deliverables : [],
    categoryId: project.categoryId ?? "",
    requiredSkillIds: Array.isArray(project.requiredSkillIds) ? project.requiredSkillIds : [],
    budgetEGP: project.budgetEGP ?? null,
    deadline: project.deadline ?? null,
    status: lower(project.status),
    publishedAt: project.publishedAt ?? null,
    createdAt: project.createdAt,
    updatedAt: project.updatedAt,
  };
}

/** Backend proposal → page shape; keeps the project summary or student name when sent. */
export function toProposal(proposal) {
  if (!proposal || typeof proposal !== "object" || typeof proposal.id !== "string") return null;
  return {
    id: proposal.id,
    projectId: proposal.projectId,
    studentId: proposal.studentId,
    priceEGP: proposal.priceEGP,
    deliveryDays: proposal.deliveryDays,
    coverMessage: proposal.coverMessage ?? "",
    attachmentIds: [],
    status: lower(proposal.status),
    submittedAt: proposal.submittedAt,
    updatedAt: proposal.updatedAt,
    project: proposal.project ? { ...proposal.project, status: lower(proposal.project.status) } : null,
    studentName: proposal.student?.displayName ?? null,
  };
}

async function allPages(path, params, convert, options) {
  const rows = [];
  for (let page = 1; page <= MAX_PAGES; page += 1) {
    const result = await apiRequest(withQuery(path, { ...params, page, pageSize: PAGE_SIZE }), options);
    if (!result.ok) return result;
    if (!Array.isArray(result.data)) return UNUSABLE;
    const converted = result.data.map(convert);
    if (converted.includes(null)) return UNUSABLE;
    rows.push(...converted);
    const totalPages = Number(result.meta?.totalPages ?? 1);
    if (!Number.isFinite(totalPages) || page >= totalPages) break;
  }
  return { ok: true, data: rows };
}

const one = (convert) => (result) => {
  if (!result.ok) return result;
  const value = convert(result.data);
  return value ? { ok: true, data: value } : UNUSABLE;
};

/* ---------- Projects ---------- */

/** Every open project, newest first. */
export const loadOpenProjects = (options) => allPages("/projects", { sort: "newest" }, toProject, options);

/** A published project, or the signed-in client's own draft. */
export async function getProject(projectId, options) {
  if (!String(projectId ?? "").trim()) return NOT_FOUND;
  return one(toProject)(await apiRequest(`/projects/${id(projectId)}`, options));
}

/** The signed-in client's projects in every status. */
export const loadMyProjects = (options) => allPages("/projects/mine", {}, toProject, options);

const lines = (text) =>
  (Array.isArray(text) ? text : String(text ?? "").split("\n")).map((line) => line.trim()).filter(Boolean);

/**
 * Project form values → request body. Empty category, budget and deadline are left
 * out (the backend refuses them as values, and a draft may not have them yet).
 */
export function toProjectBody(values) {
  const budget = String(values.budgetEGP ?? "").trim();
  return {
    title: String(values.title ?? "").trim(),
    description: String(values.description ?? "").trim(),
    scope: String(values.scope ?? "").trim(),
    deliverables: lines(values.deliverables),
    ...(values.categoryId ? { categoryId: values.categoryId } : {}),
    requiredSkillIds: [...(values.requiredSkillIds ?? [])],
    ...(budget ? { budgetEGP: budget } : {}),
    ...(values.deadline ? { deadline: values.deadline } : {}),
  };
}

/** A project from the API → the project form's values. */
export function projectToFormValues(project) {
  return {
    title: project.title ?? "",
    description: project.description ?? "",
    scope: project.scope ?? "",
    deliverables: (project.deliverables ?? []).join("\n"),
    categoryId: project.categoryId ?? "",
    requiredSkillIds: [...(project.requiredSkillIds ?? [])],
    budgetEGP: project.budgetEGP === null || project.budgetEGP === undefined ? "" : String(project.budgetEGP),
    deadline: project.deadline ?? "",
  };
}

export const createProject = (values, options) =>
  apiRequest("/projects", { ...options, method: "POST", json: toProjectBody(values) }).then(one(toProject));

export const updateProject = (projectId, values, options) =>
  apiRequest(`/projects/${id(projectId)}`, { ...options, method: "PATCH", json: toProjectBody(values) }).then(one(toProject));

/** action is publish, close or cancel. */
export const changeProject = (projectId, action, options) =>
  apiRequest(`/projects/${id(projectId)}/${action}`, { ...options, method: "POST", json: {} }).then(one(toProject));

/* ---------- Proposals ---------- */

/** Student: the signed-in student's proposals, each with its project's title and status. */
export const loadMyProposals = (options) => allPages("/proposals/mine", {}, toProposal, options);

/** Client (owner): the proposals on one project, each with the student's display name. */
export const loadProjectProposals = (projectId, options) =>
  allPages(`/projects/${id(projectId)}/proposals`, { sort: "newest" }, toProposal, options);

/** Proposal form values → request body. */
export const toProposalBody = (values) => ({
  priceEGP: String(values.priceEGP ?? "").trim(),
  deliveryDays: Number(values.deliveryDays),
  coverMessage: String(values.coverMessage ?? "").trim(),
});

/** Student: one proposal per project; repeating returns the existing one. */
export const submitProposal = (projectId, values, options) =>
  apiRequest(`/projects/${id(projectId)}/proposals`, { ...options, method: "POST", json: toProposalBody(values) }).then(one(toProposal));

export const updateProposal = (proposalId, values, options) =>
  apiRequest(`/proposals/${id(proposalId)}`, { ...options, method: "PATCH", json: toProposalBody(values) }).then(one(toProposal));

export const withdrawProposal = (proposalId, options) =>
  apiRequest(`/proposals/${id(proposalId)}/withdraw`, { ...options, method: "POST", json: {} }).then(one(toProposal));

/** Client: decision is shortlist, unshortlist or reject. */
export const decideProposal = (proposalId, decision, options) =>
  apiRequest(`/proposals/${id(proposalId)}/${decision}`, { ...options, method: "POST", json: {} }).then(one(toProposal));

/** Client: accepts the proposal and creates the order in one step. Returns the order. */
export const acceptProposal = (proposalId, options) =>
  apiRequest(`/proposals/${id(proposalId)}/accept`, { ...options, method: "POST", json: {} });

/** What a failed request means to the user; the server's message wins when it has one. */
export function projectFailure(result) {
  if (result.reason === "unavailable") return "The service could not be reached. Check your connection and try again.";
  if (result.reason === "unauthorized") return "Your session ended. Sign in again.";
  if (result.reason === "rate_limited") return "Too many attempts. Wait a moment and try again.";
  return result.message ?? "This change could not be saved. Reload and try again.";
}

/** The server's per-field messages for the named fields, as { field: message }. */
export function fieldErrors(result, fields) {
  return Object.fromEntries(
    (result.details ?? [])
      .filter((item) => fields.includes(item?.field))
      .map((item) => [item.field, item.message]),
  );
}

/** Saves the brief as a draft: creates it the first time, then updates it. */
export const saveProjectDraft = (projectId, values, options) =>
  projectId ? updateProject(projectId, values, options) : createProject(values, options);

/**
 * Saves the brief, then publishes it. draftId is set whenever the draft exists,
 * so a failed publish can be retried without creating a second project.
 */
export async function publishProjectBrief(projectId, values, options) {
  const saved = await saveProjectDraft(projectId, values, options);
  if (!saved.ok) return { ...saved, draftId: projectId ?? null };
  const published = await changeProject(saved.data.id, "publish", options);
  return { ...published, draftId: saved.data.id };
}

/** Student: one of their own proposals with its project, for the edit page. */
export async function loadMyProposal(proposalId, options) {
  const mine = await loadMyProposals(options);
  if (!mine.ok) return mine;
  const proposal = mine.data.find((item) => item.id === proposalId);
  if (!proposal) return NOT_FOUND;
  const project = await getProject(proposal.projectId, options);
  if (!project.ok) return project;
  return { ok: true, data: { proposal, project: project.data } };
}

/** Client: one of their projects with every proposal on it. */
export async function loadProjectReview(projectId, options) {
  const [project, proposals] = await Promise.all([
    getProject(projectId, options),
    loadProjectProposals(projectId, options),
  ]);
  if (!project.ok) return project;
  if (!proposals.ok) return proposals;
  return { ok: true, data: { project: project.data, proposals: proposals.data } };
}
