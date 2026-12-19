import { useLanguage } from "../../i18n/LanguageContext.js";
import { useEffect, useRef } from "react";
import { Link, useParams } from "react-router-dom";
import { useAuth } from "../../hooks/useAuth.js";
import { useRemoteData } from "../../hooks/useRemoteData.js";
import { ROLES } from "../auth/session.js";
import { PROJECT_STATUS } from "../marketplace/constants.js";
import { getProject, loadMyProposals } from "../../api/projectsApi.js";
import LoadingState from "../../components/feedback/LoadingState.jsx";
import ErrorState from "../../components/feedback/ErrorState.jsx";
import ProposalForm from "./ProposalForm.jsx";

/** The project and the signed-in student's own proposal on it (if any). */
async function loadEntry(projectId, isStudent) {
  const [project, mine] = await Promise.all([
    getProject(projectId),
    isStudent ? loadMyProposals() : Promise.resolve({ ok: true, data: [] }),
  ]);
  if (!project.ok) return project.reason === "not_found" ? { ok: true, data: { project: null, proposal: null } } : project;
  if (!mine.ok) return mine;
  return {
    ok: true,
    data: { project: project.data, proposal: mine.data.find((item) => item.projectId === projectId) ?? null },
  };
}

export default function ProposalEntry({ data: supplied }) {
  const { t } = useLanguage();
  const { projectId } = useParams();
  const { session } = useAuth();
  const heading = useRef(null);
  const isStudent = session.status === "authenticated" && session.user?.role === ROLES.STUDENT;
  const remote = useRemoteData(supplied, () => loadEntry(projectId, isStudent), `${projectId}:${session.user?.id}`);
  const project = remote.data?.project ?? null;
  const proposal = remote.data?.proposal ?? null;
  const isOpen = project?.status === PROJECT_STATUS.OPEN;

  useEffect(() => {
    window.scrollTo(0, 0);
    heading.current?.focus();
  }, [projectId]);

  return (
    <main className="min-h-screen bg-[color:var(--theme-subtle-surface,#eee9ed)] px-5 py-12 text-[color:var(--theme-text,#292127)] sm:px-8">
      <section className="mx-auto max-w-6xl rounded-2xl border-2 border-[color:var(--theme-border,#c9bac1)] bg-[var(--theme-surface,#fff)] p-6 shadow-lg sm:p-10">
        <h1 ref={heading} tabIndex={-1} className="text-3xl font-bold">
          {remote.state !== "ready"
            ? t("Your proposal")
            : !project
              ? t("Project not found")
              : proposal
                ? t("Your proposal status")
                : !isOpen
                  ? t("Proposals are closed")
                  : t("Prepare your proposal")}
        </h1>
        {remote.state === "loading" && <LoadingState message={t("Loading project…")} />}
        {remote.state === "error" && (
          <ErrorState title={t("This project could not be loaded")} onRetry={remote.retry} />
        )}
        {remote.state === "ready" && (
          <>
            {project && <h2 className="mt-4 text-xl font-semibold">{project.title}</h2>}
            <p className="mt-4 leading-7">
              {!project
                ? t("This project is unavailable. Browse the catalogue for another opportunity.")
                : !isStudent
                  ? t("Sign in with a student account to send a proposal.")
                  : proposal
                    ? t("You have already sent a proposal for this project.")
                    : !isOpen
                      ? t("This project is not accepting proposals.")
                      : t("Prepare your offer below. The client sees your price, delivery time and message.")}
            </p>
            <Link
              to={project ? `/projects/${project.id}` : "/projects"}
              className="mt-6 inline-flex min-h-11 items-center rounded-lg border border-miu-red px-4 font-semibold text-[var(--theme-accent,var(--color-miu-red))] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-miu-red"
            >
              {project ? t("Back to project") : t("Browse projects")}
            </Link>
            {project && isStudent && (isOpen || proposal) && (
              <ProposalForm
                key={`${project.id}:${session.user?.id}`}
                project={project}
                proposal={proposal}
                onSubmitted={remote.retry}
              />
            )}
          </>
        )}
      </section>
    </main>
  );
}
