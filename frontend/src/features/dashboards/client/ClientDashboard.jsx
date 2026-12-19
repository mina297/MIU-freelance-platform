import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import DashboardLayout from "../shared/DashboardLayout.jsx";
import { useDashboardSection } from "../shared/useDashboardSection.js";
import { DashboardStat } from "../shared/DashboardUi.jsx";
import { useAuth } from "../../../hooks/useAuth.js";
import { useLanguage } from "../../../i18n/LanguageContext.js";
import { formatEGP } from "../../../utils/formatEGP.js";
import { getClientDashboard } from "../../../api/dashboardApi.js";
import {
  PROJECT_FILTERS,
  clientMetrics,
  clientProjectRows,
  orderBreakdown,
  proposalBreakdown,
  selectClientJobs,
  spendingCards,
} from "./clientDashboardModel.js";
import "../dashboard.css";
import "./clientDashboard.css";
import "../shared/dashboardTheme.css";
import "../shared/dashboardThemePalette.css";

import { Icon } from "./ClientDashboardUi.jsx";
import { JobsTable } from "./ClientDashboardPanels.jsx";
import { clientDashboardNavigation as navigation } from "./clientDashboardNavigation.js";

/** `initialState` lets tests and previews render a loaded dashboard without a server. */
export default function ClientDashboard({ initialState }) {
  const { t, locale } = useLanguage();
  const { session } = useAuth();
  const { activeSection: section } = useDashboardSection(
    navigation.map(([id, label]) => ({ id, label })),
    "overview",
  );
  const [state, setState] = useState(initialState ?? { phase: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("All");

  useEffect(() => {
    if (initialState) return undefined;
    let current = true;
    getClientDashboard().then((result) => {
      if (current)
        setState(result.ok ? { phase: "ready", summary: result.summary } : { phase: "error", reason: result.reason });
    });
    return () => {
      current = false;
    };
  }, [attempt, initialState]);
  const retry = () => {
    setState({ phase: "loading" });
    setAttempt((n) => n + 1);
  };

  const summary = state.phase === "ready" ? state.summary : null;
  const metrics = clientMetrics(summary);
  const rows = clientProjectRows(summary);
  const label = navigation.find(([key]) => key === section)[1];
  const name = session.status === "authenticated" ? session.user.displayName : "";
  const money = (amount) => formatEGP(amount, locale);

  return (
    <DashboardLayout
      contentOnly
      title="Client dashboard"
      variant="client"
      navItems={navigation.map(([id, label]) => ({
        id,
        label,
        icon: <Icon name={id} />,
        badge: id === "applicants" && metrics.applicants ? metrics.applicants : undefined,
      }))}
      defaultSection="overview"
      mainId="client-main"
      navLabel="Client workspace"
      caption="CLIENT WORKSPACE"
    >
      <div className="sd-welcome">
        <div>
          <h1>{section === "overview" ? name || t("Client dashboard") : t(label)}</h1>
          <p>{t("Your projects, applicants and payments in one place.")}</p>
        </div>
        <Link className="sd-button sd-primary" to="/client/projects/new">
          <Icon name="plus" />
          {t("Post a Job")}
        </Link>
      </div>

      {state.phase === "loading" ? (
        <section role="status" className="sd-panel sd-loading">
          {t("Loading client dashboard…")}
          <div />
          <div />
        </section>
      ) : state.phase === "error" ? (
        <section className="sd-panel sd-empty" role="alert">
          <h2>{t("Dashboard unavailable")}</h2>
          <p>
            {state.reason === "unauthorized"
              ? t("Your session has ended. Sign in again to see your dashboard.")
              : t("The dashboard could not be loaded. Please try again.")}
          </p>
          {state.reason === "unavailable" && (
            <button className="sd-button sd-primary" onClick={retry}>
              {t("Try again")}
            </button>
          )}
        </section>
      ) : (
        <>
          {section === "overview" && (
            <div className="sd-stats">
              {[
                ["Open jobs", metrics.open, "Accepting applications", "briefcase"],
                ["New applicants", metrics.applicants, "Waiting for your review", "users"],
                ["Active jobs", metrics.active, metrics.active ? "Work in progress" : "No active work", "clock"],
                ["Completed jobs", metrics.completed, "Accepted orders", "checkCircle"],
              ].map(([title, value, caption, icon]) => (
                <DashboardStat key={title} label={title} value={value} caption={caption} icon={<Icon name={icon} />} />
              ))}
            </div>
          )}

          {section === "jobs" && (
            <div className="cd-filters">
              <label>
                {t("Search jobs")}
                <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} />
              </label>
              <label>
                {t("Status")}
                <select value={status} onChange={(event) => setStatus(event.target.value)}>
                  {PROJECT_FILTERS.map((item) => (
                    <option key={item} value={item}>
                      {t(item)}
                    </option>
                  ))}
                </select>
              </label>
              <button
                className="sd-button sd-secondary"
                onClick={() => {
                  setQuery("");
                  setStatus("All");
                }}
              >
                {t("Clear filters")}
              </button>
            </div>
          )}
          {["overview", "jobs"].includes(section) && (
            <JobsTable
              jobs={section === "jobs" ? selectClientJobs(rows, query, status) : rows}
              filtered={section === "jobs"}
            />
          )}
          {["overview", "jobs"].includes(section) && (
            <p>
              <Link to="/client/projects">{t("Manage all my projects")}</Link>
            </p>
          )}

          {section === "applicants" && (
            <section className="sd-panel sd-summary">
              <h2>{t("Incoming applicants")}</h2>
              <p>{t("Proposals received on your projects, by status.")}</p>
              <ul>
                {proposalBreakdown(summary).map((item) => (
                  <li key={item.key}>
                    <span>{t(item.label)}</span> <b>{item.value}</b>
                  </li>
                ))}
              </ul>
              <Link className="sd-button sd-secondary" to="/client/projects">
                {t("Review applicants")}
              </Link>
            </section>
          )}

          {["overview", "active", "completed"].includes(section) && (
            <section className="sd-panel sd-summary">
              <h2>{section === "completed" ? t("Completed Jobs") : t("Orders")}</h2>
              <p>
                {metrics.active} {t("in progress")} • {metrics.completed} {t("completed")}
                {metrics.awaitingPayment ? ` • ${metrics.awaitingPayment} ${t("awaiting payment")}` : ""}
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
                <p>{t("No active projects or service orders.")}</p>
              )}
              <div className="cd-actions">
                <Link className="sd-button sd-secondary" to="/client/orders">
                  {t("Open my orders")}
                </Link>
                {metrics.awaitingPayment > 0 && (
                  <Link className="sd-button sd-primary" to="/payments">
                    {t("Pay for my orders")}
                  </Link>
                )}
              </div>
            </section>
          )}

          {section === "overview" && (
            <section className="sd-panel sd-summary">
              <h2>{t("Spending summary")}</h2>
              <strong>{money(summary.payments.paidEGP ?? 0)}</strong>
              <p>{t("Paid so far across your orders, held in escrow until each order is accepted.")}</p>
              <ul>
                {spendingCards(summary.payments)
                  .filter((card) => card.label !== "Paid so far")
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

          {section === "profile" && (
            <section className="sd-panel sd-summary">
              <h2>{name}</h2>
              <p>{t("Your public client profile and account details.")}</p>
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
      )}
      <footer className="sd-footer">
        <span>{t("© 2026 MIU Freelance")}</span>
        <Link to="/help">{t("Help & support")}</Link>
      </footer>
    </DashboardLayout>
  );
}
