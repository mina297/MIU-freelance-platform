import { Link } from "react-router-dom";
import { useLanguage } from "../../../i18n/LanguageContext.js";
import { Badge } from "./ClientDashboardUi.jsx";
import { formatEGP } from "../../../utils/formatEGP.js";
import { shortDate } from "./clientDashboardModel.js";

/** The client's most recent projects, as returned by the backend. */
export function JobsTable({ jobs, filtered }) {
  const { t, locale } = useLanguage();

  return (
    <section className="sd-panel cd-jobs">
      <div className="sd-panel-heading">
        <h2>{t("My Jobs")}</h2>
        <p>
          {filtered
            ? t("{count} matching projects", { count: jobs.length })
            : t("Your most recent projects")}
        </p>
      </div>
      {jobs.length ? (
        <>
          <div className="cd-table-head" aria-hidden="true">
            <span>{t("Title")}</span>
            <span>{t("Status")}</span>
            <span>{t("Budget")}</span>
            <span>{t("Last updated")}</span>
            <span />
          </div>
          {jobs.map((job) => (
            <article className="cd-job-row" key={job.id}>
              <div className="cd-job-title">
                <h3>{job.title || t("Untitled project")}</h3>
              </div>
              <div className="cd-job-status">
                <Badge status={job.status} />
              </div>
              <div className="cd-job-applicants">
                <small className="cd-mobile-label">{t("Budget")}</small>
                <b>{job.budgetEGP === null ? t("Not set") : formatEGP(job.budgetEGP, locale)}</b>
              </div>
              <div className="cd-job-deadline">
                <small className="cd-mobile-label">{t("Last updated")}</small>
                <time dateTime={job.updatedAt}>{shortDate(job.updatedAt, locale)}</time>
              </div>
              <Link className="sd-more" to={`/projects/${job.id}`} aria-label={t("View job: {value0}", { value0: job.title || t("Untitled project") })}>
                {t("View")}
              </Link>
            </article>
          ))}
        </>
      ) : (
        <div className="sd-empty">
          <h3>{t("No matching jobs")}</h3>
          <p>{t("Try another search or post your first project.")}</p>
        </div>
      )}
    </section>
  );
}
