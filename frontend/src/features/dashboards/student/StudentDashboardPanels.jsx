import { useLanguage } from "../../../i18n/LanguageContext.js";
import { Link } from "react-router-dom";
import { formatEGP } from "../../../utils/formatEGP.js";
import {
  applicationRows,
  earningsCards,
  orderBreakdown,
  shortDate,
  studentMetrics,
} from "./studentDashboardModel.js";
import { Icon } from "./StudentDashboardUi.jsx";
import { Badge, DashboardStat } from "../shared/DashboardUi.jsx";

function Empty({ children, to = "/projects", action = "Browse Jobs →" }) {
  const { t } = useLanguage();

  return (
    <div className="sd-empty">
      <p>{children}</p>
      <Link to={to}>{t(action)}</Link>
    </div>
  );
}

export function ApplicationsTable({ rows }) {
  const { t, locale } = useLanguage();

  return (
    <section className="sd-panel sd-applications">
      <div className="sd-panel-heading">
        <h2>{t("My Applications")}</h2>
        <p>{t("Your most recent proposals")}</p>
      </div>
      {rows.length ? (
        <>
          <div className="sd-table-head">
            <span>{t("Job")}</span>
            <span>{t("Proposed price")}</span>
            <span>{t("Status")}</span>
            <span>{t("Last updated")}</span>
            <span />
          </div>
          {rows.map((row) => (
            <article className="sd-table-row" key={row.id}>
              <h3>{row.title}</h3>
              <div className="sd-cell sd-price">
                <small>{t("Proposed price")}</small>
                {formatEGP(row.priceEGP, locale)}
              </div>
              <div className="sd-status">
                <Badge status={row.status} />
              </div>
              <div className="sd-cell">
                <small>{t("Last updated")}</small>
                {shortDate(row.updatedAt, locale)}
              </div>
              <Link className="sd-more" to="/student/proposals" aria-label={t("View application: {value0}", { value0: row.title })}>
                {t("View")}
              </Link>
            </article>
          ))}
        </>
      ) : (
        <Empty>{t("No applications yet. Your next opportunity starts here.")}</Empty>
      )}
    </section>
  );
}

export function OrdersPanel({ summary, heading }) {
  const { t } = useLanguage();
  const metrics = studentMetrics(summary);
  return (
    <section className="sd-panel sd-summary">
      <h2>{t(heading)}</h2>
      <p>
        {metrics.active} {t("in progress")} • {metrics.completed} {t("completed")}
      </p>
      {summary.orders.total ? (
        <ul>
          {orderBreakdown(summary).map((item) => (
            <li key={item.key}>
              <span>{t(item.label)}</span> <b>{item.value}</b>
            </li>
          ))}
        </ul>
      ) : (
        <Empty to="/student/services" action="Manage my services →">
          {t("No active projects or service orders yet.")}
        </Empty>
      )}
      <Link className="sd-button sd-secondary" to="/student/orders">
        {t("Open my orders")}
      </Link>
    </section>
  );
}

export function StudentSectionViews({ section, summary, name, navigate }) {
  const { t, locale } = useLanguage();
  const metrics = studentMetrics(summary);
  const money = (amount) => formatEGP(amount, locale);
  return (
    <>
      {section === "overview" && (
        <div className="sd-stats">
          {[
            ["Applications sent", metrics.applications, metrics.pending ? "Waiting for a response" : "All time", "send"],
            ["Active jobs", metrics.active, metrics.active ? "Work in progress" : "No active work", "briefcase"],
            ["Completed jobs", metrics.completed, "Accepted orders", "check"],
            ["Published services", metrics.publishedServices, "Visible to clients", "star"],
          ].map(([title, value, caption, icon]) => (
            <DashboardStat key={title} label={title} value={value} caption={caption} icon={<Icon name={icon} />} />
          ))}
        </div>
      )}
      {["overview", "applications"].includes(section) && (
        <ApplicationsTable rows={applicationRows(summary)} />
      )}
      {["overview", "active"].includes(section) && (
        <section>
          <div className="sd-section-heading">
            <div>
              <h2>{t("Active Jobs")}</h2>
              <p>
                {metrics.active} {t("projects in progress")}
              </p>
            </div>
            {section === "overview" && <button onClick={() => navigate("active")}>{t("View all →")}</button>}
          </div>
          <OrdersPanel summary={summary} heading="Orders" />
        </section>
      )}
      {section === "overview" && (
        <section className="sd-panel sd-summary">
          <h2>{t("Earnings summary")}</h2>
          <strong>{money(summary.earnings.payoutEGP ?? 0)}</strong>
          <p>{t("Paid out to you after the platform fee")}</p>
          <ul>
            {earningsCards(summary.earnings)
              .filter((card) => card.label !== "Payout received")
              .map((card) => (
                <li key={card.label}>
                  <span>{t(card.label)}</span> <b>{money(card.value)}</b>
                </li>
              ))}
          </ul>
          <small>{t("Sandbox payments. No real money moves.")}</small>
          <Link to="/payments">{t("Open Payments & escrow")}</Link>
        </section>
      )}
      {section === "completed" && <OrdersPanel summary={summary} heading="Completed work" />}
      {section === "profile" && (
        <section className="sd-panel sd-summary">
          <h2>{name}</h2>
          <p>{t("Your public profile, skills and portfolio.")}</p>
          <Link className="sd-button sd-secondary" to="/profile">
            {t("My profile")}
          </Link>
        </section>
      )}
      {section === "settings" && (
        <section className="sd-panel sd-summary">
          <h2>{t("Account settings")}</h2>
          <p>{t("Password, language and session management are in your account settings.")}</p>
          <Link className="sd-button sd-secondary" to="/profile/edit">
            {t("Edit my profile")}
          </Link>
        </section>
      )}
    </>
  );
}
