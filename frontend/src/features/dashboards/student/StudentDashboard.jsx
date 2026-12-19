import { useLanguage } from "../../../i18n/LanguageContext.js";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../../../hooks/useAuth.js";
import { getStudentDashboard } from "../../../api/dashboardApi.js";
import "../dashboard.css";
import "../shared/dashboardTheme.css";
import "../shared/dashboardThemePalette.css";
import DashboardLayout from "../shared/DashboardLayout.jsx";
import { useDashboardSection } from "../shared/useDashboardSection.js";
import { Icon } from "./StudentDashboardUi.jsx";
import { StudentSectionViews } from "./StudentDashboardPanels.jsx";
import { studentDashboardNavigation as navigation } from "./studentDashboardNavigation.js";

/** `initialState` lets tests and previews render a loaded dashboard without a server. */
export default function StudentDashboard({ initialState }) {
  const { t } = useLanguage();
  const { session } = useAuth();
  const { activeSection: section, navigate } = useDashboardSection(
    navigation.map(([id, label]) => ({ id, label })),
    "overview",
  );
  const [state, setState] = useState(initialState ?? { phase: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (initialState) return undefined;
    let current = true;
    getStudentDashboard().then((result) => {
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

  const label = navigation.find(([key]) => key === section)[1];
  const name = session.status === "authenticated" ? session.user.displayName : "";
  const firstName = name.split(" ")[0];
  return (
    <DashboardLayout
      contentOnly
      title="Student dashboard"
      variant="student"
      navItems={navigation.map(([id, label]) => ({
        id,
        label,
        icon: <Icon name={id} />,
      }))}
      defaultSection="overview"
      mainId="student-main"
      navLabel="Student workspace"
      caption="STUDENT WORKSPACE"
    >
      <div className="sd-welcome">
        <div>
          <h1>{section === "overview" ? t("Welcome back, {name}", { name: firstName }) : t(label)}</h1>
          <p>{t("Keep your applications and current projects moving forward.")}</p>
        </div>
        <Link className="sd-button sd-primary" to="/projects">
          <Icon name="search" />
          {t("Browse Jobs")}
        </Link>
      </div>
      {state.phase === "loading" ? (
        <section role="status" className="sd-panel sd-loading">
          {t("Loading dashboard…")}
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
        <StudentSectionViews section={section} summary={state.summary} name={name} navigate={navigate} />
      )}
      <footer className="sd-footer">
        <span>{t("© 2026 MIU Freelance")}</span>
        <Link to="/help">{t("Help & support")}</Link>
      </footer>
    </DashboardLayout>
  );
}
