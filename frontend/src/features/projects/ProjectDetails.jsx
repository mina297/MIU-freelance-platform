import { useLanguage } from "../../i18n/LanguageContext.js";
import {
  ArrowLeft,
  ArrowRight,
  BriefcaseBusiness,
  CalendarDays,
  Clock3,
  FolderOpen,
  Info,
} from "lucide-react";
import PublicLink from "../../components/navigation/PublicLink.jsx";
import { getClientProfileById } from "../profiles/utils/getClientProfile.js";
import { formatDate } from "../../utils/formatDate.js";
import { formatEGP } from "../../utils/formatEGP.js";
import { PROJECT_STATUS } from "../marketplace/constants.js";
import { useRemoteData } from "../../hooks/useRemoteData.js";
import { getProject } from "../../api/projectsApi.js";
import LoadingState from "../../components/feedback/LoadingState.jsx";
import ErrorState from "../../components/feedback/ErrorState.jsx";
import { categoryNames, clientNames, skillNames } from "./catalogueModel.js";
import { useTaxonomy } from "../marketplace/taxonomy.js";

function BackButton({ onBack }) {
  const { t } = useLanguage();

  return (
    <button
      type="button"
      onClick={onBack}
      className="inline-flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm font-semibold text-[var(--theme-accent,var(--color-miu-red))] hover:bg-[color:var(--theme-accent-surface,#f9e6eb)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-miu-red"
    >
      <ArrowLeft size={17} aria-hidden="true" /> {t("All projects")}
    </button>
  );
}

/** Loads a published project (or the client's own draft) and shows it. */
export default function ProjectDetails({ projectId, onBack, onPropose, project: supplied }) {
  const { t } = useLanguage();
  const remote = useRemoteData(supplied, () => getProject(projectId), projectId);
  // project={null} (tests, previews) shows the not-found state without a request.
  if (supplied === null) return <ProjectDetailsView project={null} onBack={onBack} />;
  if (remote.state === "loading" || (remote.state === "error" && remote.reason !== "not_found"))
    return (
      <main className="grid min-h-screen place-items-center bg-[color:var(--theme-subtle-surface,#eee9ed)] px-5 text-center">
        <div className="max-w-md rounded-2xl border-2 border-[color:var(--theme-border,#c9bac1)] bg-[var(--theme-surface,#fff)] p-8 shadow-lg">
          <h1 id="project-details-heading" tabIndex={-1} className="text-2xl font-bold">
            {t("Project details")}
          </h1>
          {remote.state === "loading" ? (
            <LoadingState message={t("Loading project…")} />
          ) : (
            <ErrorState title={t("This project could not be loaded")} onRetry={remote.retry} />
          )}
          <div className="mt-5">
            <BackButton onBack={onBack} />
          </div>
        </div>
      </main>
    );
  return <ProjectDetailsView project={remote.data} onBack={onBack} onPropose={onPropose} />;
}

function ProjectDetailsView({ project, onBack, onPropose }) {
  const { t, locale } = useLanguage();
  useTaxonomy(); // names below come from the server's lists

  if (!project) {
    return (
      <main className="grid min-h-screen place-items-center bg-[color:var(--theme-subtle-surface,#eee9ed)] px-5 text-center">
        <div className="max-w-md rounded-2xl border-2 border-[color:var(--theme-border,#c9bac1)] bg-[var(--theme-surface,#fff)] p-8 shadow-lg">
          <FolderOpen
            size={34}
            aria-hidden="true"
            className="mx-auto text-[var(--theme-accent,var(--color-miu-red))]"
          />
          <h1
            id="project-details-heading"
            tabIndex={-1}
            className="mt-4 text-2xl font-bold"
          >
            {t("Project not found")}
          </h1>
          <p className="mt-2 text-sm text-[color:var(--theme-muted-text,#6b6066)]">
            {t("This project is unavailable or is not published.")}
          </p>
          <div className="mt-5">
            <BackButton onBack={onBack} />
          </div>
        </div>
      </main>
    );
  }

  const clientProfile = getClientProfileById(project.clientId);
  const clientName = clientProfile?.profile.displayName ?? clientNames.get(project.clientId) ?? t("Client");
  const initials = clientName
    .split(" ")
    .map((part) => part[0])
    .slice(0, 2)
    .join("");
  // The owner can open an incomplete draft, whose budget and deadline are still empty.
  const deadline = project.deadline ? formatDate(project.deadline, locale) : t("Not set");
  const isOpen = project.status === PROJECT_STATUS.OPEN;
  const hasDetailedBrief = Boolean(
    project.scope || project.deliverables?.length,
  );

  return (
    <div className="min-h-screen bg-[color:var(--theme-subtle-surface,#eee9ed)] font-sans text-[color:var(--theme-text,#292127)]">
      <main>
        <section className="relative overflow-hidden bg-[#351923] text-white">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -end-28 -top-40 size-[450px] rounded-full border-[80px] border-white/[0.06]"
          />
          <div className="relative mx-auto max-w-[1180px] px-5 pb-14 pt-8 sm:px-8 sm:pb-16">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm font-semibold text-[#f5c5d0] hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              <ArrowLeft size={17} aria-hidden="true" /> {t("Browse projects")}
            </button>
            <div className="mt-8 flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-white/15 px-3 py-1.5 text-xs font-semibold text-white">
                {t(categoryNames.get(project.categoryId) ?? "")}
              </span>
              <span
                className={`rounded-full px-3 py-1.5 text-xs font-semibold ${isOpen ? "bg-[color:var(--theme-success-surface,#ddf5e4)] text-[color:var(--theme-success-text,#206b40)]" : "bg-white/15 text-white"}`}
              >
                {isOpen
                  ? t("Open for proposals")
                  : project.status === PROJECT_STATUS.CLOSED
                    ? t("Closed — not accepting proposals")
                    : project.status === PROJECT_STATUS.CANCELLED
                      ? t("Cancelled — not accepting proposals")
                      : t("Not accepting proposals")}
              </span>
            </div>
            <h1
              id="project-details-heading"
              tabIndex={-1}
              className="mt-5 max-w-3xl text-4xl font-bold leading-[1.14] tracking-[-0.045em] sm:text-5xl"
            >
              {project.title || t("Untitled project")}
            </h1>
            <p className="mt-4 max-w-2xl text-base leading-7 text-[#eedde2]">
              {project.description}
            </p>
            <div className="mt-7 flex flex-wrap gap-x-6 gap-y-2 text-sm text-[#e4c8d0]">
              <span className="flex items-center gap-2">
                <Clock3 size={16} aria-hidden="true" /> {t("Posted")}{" "}
                {formatDate(project.createdAt, locale)}
              </span>
              <span className="flex items-center gap-2">
                <CalendarDays size={16} aria-hidden="true" /> {t("Due")}{" "}
                {deadline}
              </span>
            </div>
          </div>
        </section>

        <div className="mx-auto grid max-w-[1180px] gap-7 px-5 py-9 sm:px-8 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
          <div className="space-y-6">
            <section
              aria-labelledby="overview-heading"
              className="rounded-2xl border-2 border-[color:var(--theme-border,#c9bac1)] bg-[var(--theme-surface,#fff)] p-6 shadow-[0_5px_18px_rgba(57,34,40,0.08)] sm:p-8"
            >
              <div className="flex items-center gap-3">
                <span className="grid size-11 place-items-center rounded-xl bg-[color:var(--theme-accent-surface,#f7e4ea)] text-[var(--theme-accent,var(--color-miu-red))]">
                  <BriefcaseBusiness size={21} aria-hidden="true" />
                </span>
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.14em] text-[var(--theme-accent,var(--color-miu-red))]">
                    {t("The opportunity")}
                  </p>
                  <h2 id="overview-heading" className="text-xl font-bold">
                    {t("Project overview")}
                  </h2>
                </div>
              </div>
              <div className="mt-6">
                <h3 className="text-sm font-bold text-[color:var(--theme-text,#342a2f)]">
                  {t("Scope of work")}
                </h3>
                <p className="mt-2 text-base leading-8 text-[color:var(--theme-muted-text,#594f54)]">
                  {project.scope || project.description}
                </p>
              </div>
              {project.deliverables?.length > 0 && (
                <div className="mt-7 border-t border-[color:var(--theme-border,#d9cbd2)] pt-6">
                  <h3 className="text-sm font-bold text-[color:var(--theme-text,#342a2f)]">
                    {t("Expected deliverables")}
                  </h3>
                  <ul className="mt-3 grid gap-3 sm:grid-cols-2">
                    {project.deliverables.map((deliverable) => (
                      <li
                        key={deliverable}
                        className="flex gap-3 rounded-xl border border-[color:var(--theme-border,#dac8d0)] bg-[color:var(--theme-accent-surface,#fbf7f9)] p-4 text-sm font-medium leading-6 text-[color:var(--theme-muted-text,#554650)]"
                      >
                        <span
                          aria-hidden="true"
                          className="mt-2 size-1.5 shrink-0 rounded-full bg-miu-red"
                        />
                        {deliverable}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {!hasDetailedBrief && (
                <p className="mt-3 text-sm text-[color:var(--theme-muted-text,#796a71)]">
                  {t("No additional brief has been provided.")}
                </p>
              )}
              <div className="mt-7 border-t border-[color:var(--theme-border,#d9cbd2)] pt-6">
                <h3 className="text-sm font-bold text-[color:var(--theme-text,#342a2f)]">
                  {t("Skills needed")}
                </h3>
                <div className="mt-3 flex flex-wrap gap-2">
                  {project.requiredSkillIds.map((id) => (
                    <span
                      key={id}
                      className="rounded-lg border border-[color:var(--theme-border,#cdbac3)] bg-[color:var(--theme-accent-surface,#f6eef2)] px-3 py-2 text-sm font-medium text-[color:var(--theme-muted-text,#634757)]"
                    >
                      {t(skillNames.get(id) ?? id)}
                    </span>
                  ))}
                </div>
              </div>
            </section>
            <section
              aria-labelledby="timeline-heading"
              className="rounded-2xl border-2 border-[color:var(--theme-border,#c9bac1)] bg-[var(--theme-surface,#fff)] p-6 shadow-[0_5px_18px_rgba(57,34,40,0.08)] sm:p-8"
            >
              <h2 id="timeline-heading" className="text-xl font-bold">
                {t("Project timeline")}
              </h2>
              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-[color:var(--theme-border,#d4c3cb)] bg-[color:var(--theme-accent-surface,#faf7f9)] p-4">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[color:var(--theme-muted-text,#785d6b)]">
                    {t("Published")}
                  </p>
                  <p className="mt-2 font-bold">
                    {formatDate(project.createdAt, locale)}
                  </p>
                </div>
                <div className="rounded-xl border border-[color:var(--theme-border,#d4c3cb)] bg-[color:var(--theme-accent-surface,#faf7f9)] p-4">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[color:var(--theme-muted-text,#785d6b)]">
                    {t("Delivery deadline")}
                  </p>
                  <p className="mt-2 font-bold">
                    {deadline}
                  </p>
                </div>
              </div>
            </section>
          </div>

          <aside
            className="space-y-5 lg:sticky lg:top-6"
            aria-label={t("Project summary")}
          >
            <div className="overflow-hidden rounded-2xl border-2 border-[color:var(--theme-border,#b96a80)] bg-[var(--theme-surface,#fff)] shadow-[0_8px_24px_rgba(68,26,40,0.11)]">
              <div className="bg-[color:var(--theme-accent-surface,#f5e5eb)] px-6 py-5">
                <p className="text-xs font-bold uppercase tracking-[0.14em] text-[color:var(--theme-accent,#8e465c)]">
                  {t("Project budget")}
                </p>
                <p className="mt-1 text-3xl font-bold tracking-[-0.04em] text-[color:var(--theme-accent,#341e2a)]">
                  {typeof project.budgetEGP === "number" ? formatEGP(project.budgetEGP, locale) : t("Not set")}
                </p>
              </div>
              <div className="px-6 py-5">
                <p className="flex items-center gap-2 text-sm text-[color:var(--theme-muted-text,#62545c)]">
                  <CalendarDays size={17} aria-hidden="true" /> {t("Deadline:")}{" "}
                  <strong className="text-[color:var(--theme-text,#342a2f)]">
                    {deadline}
                  </strong>
                </p>
                <div className="mt-5 rounded-xl border border-[color:var(--theme-border,#dfc4ce)] bg-[color:var(--theme-accent-surface,#fff7f9)] p-4 text-sm leading-6 text-[color:var(--theme-muted-text,#694c5b)]">
                  <Info
                    size={18}
                    className="mb-2 text-[var(--theme-accent,var(--color-miu-red))]"
                    aria-hidden="true"
                  />{" "}
                  {isOpen
                    ? t(
                        "Students can send one proposal for this project on the next screen. The client sees it with your price, delivery time and message.",
                      )
                    : t("This project is not accepting proposals.")}
                </div>
                {isOpen && onPropose && (
                  <button
                    type="button"
                    onClick={onPropose}
                    className="mt-5 flex min-h-12 w-full items-center justify-center rounded-xl bg-miu-red px-4 text-sm font-bold text-white hover:bg-miu-red-dark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-miu-red"
                  >
                    {t("Submit proposal")}
                  </button>
                )}
                <button
                  type="button"
                  onClick={onBack}
                  className="mt-5 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-miu-red px-4 text-sm font-bold text-white hover:bg-miu-red-dark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-miu-red"
                >
                  {t("Explore more projects")}{" "}
                  <ArrowRight size={16} aria-hidden="true" />
                </button>
              </div>
            </div>
            <div className="rounded-2xl border-2 border-[color:var(--theme-border,#c9bac1)] bg-[var(--theme-surface,#fff)] p-5">
              <p className="text-xs font-bold uppercase tracking-[0.13em] text-[color:var(--theme-muted-text,#8d596b)]">
                {t("About the client")}
              </p>
              <div className="mt-4 flex items-center gap-3">
                <span
                  className="grid size-11 place-items-center rounded-full bg-[color:var(--theme-accent-surface,#f3e2e8)] text-xs font-bold text-[color:var(--theme-accent,#9b4c62)]"
                  aria-hidden="true"
                >
                  {initials}
                </span>
                <div>
                  {clientProfile ? (
                    <PublicLink
                      className="font-bold underline underline-offset-4"
                      href={`/clients/${encodeURIComponent(project.clientId)}`}
                    >
                      {clientName}
                    </PublicLink>
                  ) : (
                    <p className="font-bold">{clientName}</p>
                  )}
                  <p className="text-xs text-[color:var(--theme-muted-text,#7e6c75)]">
                    {t("Project client")}
                  </p>
                </div>
              </div>
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
}
