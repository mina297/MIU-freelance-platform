import { useLanguage } from "../../i18n/LanguageContext.js";
import { useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, FilePenLine, Plus } from "lucide-react";
import { useAuth } from "../../hooks/useAuth.js";
import { useRemoteData } from "../../hooks/useRemoteData.js";
import { loadMyProjects } from "../../api/projectsApi.js";
import LoadingState from "../../components/feedback/LoadingState.jsx";
import ErrorState from "../../components/feedback/ErrorState.jsx";
import { formatEGP } from "../../utils/formatEGP.js";
import { formatDate } from "../../utils/formatDate.js";
import "./project-create.css";
import ProjectActions from "./ProjectActions.jsx";

const STATUS_LABELS = {
  open: "OPEN",
  selected: "PROPOSAL ACCEPTED",
  closed: "CLOSED",
  cancelled: "CANCELLED",
};

/** `projects` skips the request; tests pass it. */
export default function ClientProjects({ projects: suppliedProjects }) {
  const { t, locale } = useLanguage();

  const { session } = useAuth();
  const remote = useRemoteData(suppliedProjects, loadMyProjects, session.user?.id ?? "");
  const projects = [...(remote.data ?? [])].sort((a, b) =>
    String(b.updatedAt).localeCompare(String(a.updatedAt)),
  );
  const heading = useRef(null);
  useEffect(() => {
    heading.current?.focus();
  }, []);
  return (
    <main className="project-create">
      <section className="project-create__hero">
        <div className="project-create__container">
          <div className="project-create__hero-links">
            <Link to="/client/projects/new">
              <Plus size={16} aria-hidden="true" /> {t("Create a project")}
            </Link>
          </div>
          <p className="project-create__eyebrow">
            {t("YOUR CLIENT WORKSPACE")}
          </p>
          <h1 ref={heading} tabIndex={-1}>
            {t("Your ideas.")}
            <br />
            <em>{t("Taking shape.")}</em>
          </h1>
          <p>
            {t(
              "Revisit a draft, refine an open brief, and keep your projects moving.",
            )}
          </p>
        </div>
      </section>
      <div className="project-create__container project-create__project-list">
        <div>
          <h2 className="text-2xl font-bold">
            {t("My projects")}{" "}
            {remote.state === "ready" && (
              <span className="text-base font-normal">({projects.length})</span>
            )}
          </h2>
        </div>
        {remote.state === "loading" ? (
          <LoadingState message={t("Loading your projects…")} />
        ) : remote.state === "error" ? (
          <ErrorState
            title={t("Your projects could not be loaded")}
            onRetry={remote.retry}
          />
        ) : !projects.length ? (
          <section className="project-create__panel project-create__brief">
            <FilePenLine aria-hidden="true" />
            <h3>{t("No projects yet")}</h3>
            <p>
              {t(
                "Start a brief and save it as a draft whenever you need a break.",
              )}
            </p>
            <div className="project-create__success-links">
              <Link to="/client/projects/new">
                {t("Create your first project")}{" "}
                <ArrowRight size={16} aria-hidden="true" />
              </Link>
            </div>
          </section>
        ) : (
          projects.map((record) => {
            const draft = record.status === "draft";
            return (
              <article
                key={record.id}
                className="project-create__panel project-create__brief"
              >
                <div className="project-create__list-meta">
                  <span className="project-create__eyebrow">
                    {draft
                      ? t("PRIVATE DRAFT")
                      : t(STATUS_LABELS[record.status] ?? record.status.toUpperCase())}
                  </span>
                  <span>
                    {t("Updated")}{" "}
                    {formatDate(String(record.updatedAt).slice(0, 10), locale)}
                  </span>
                </div>
                <h3>
                  {record.title.trim() || t("Untitled project")}
                </h3>
                <p className="project-create__prose">
                  {draft
                    ? t(
                        "Only you can access this draft. Complete the brief before publishing.",
                      )
                    : t("{budget} · Deadline {date}", {
                        budget: formatEGP(record.budgetEGP, locale),
                        date: formatDate(record.deadline, locale),
                      })}
                </p>
                <div className="project-create__success-links">
                  {["draft", "open"].includes(record.status) && (
                    <Link to={`/client/projects/${record.id}/edit`}>
                      {draft ? t("Continue draft") : t("Edit project")}{" "}
                      <ArrowRight size={16} aria-hidden="true" />
                    </Link>
                  )}
                  {!draft && (
                    <Link to={`/client/projects/${record.id}/proposals`}>
                      {t("Review proposals")}
                    </Link>
                  )}
                  {!draft && (
                    <Link to={`/projects/${record.id}`}>
                      {t("View project")}
                    </Link>
                  )}
                </div>
                <ProjectActions project={record} onChanged={remote.retry} />
              </article>
            );
          })
        )}
      </div>
    </main>
  );
}
