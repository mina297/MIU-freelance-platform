import { Navigate, useLocation } from "react-router-dom";
import { useEffect } from "react";
import { useLanguage } from "../../i18n/LanguageContext.js";
import { useAuth } from "../../hooks/useAuth.js";
import { getRouteAccess } from "./session.js";

export default function ProtectedRoute({ route, children }) {
  const { session, sessionPhase, refreshSession } = useAuth();
  const { t } = useLanguage();
  const location = useLocation();
  useEffect(() => {
    if (refreshSession) void refreshSession();
  }, [refreshSession, location.pathname]);
  if (
    route.access !== "public" &&
    ["loading", "authenticating", "signingOut"].includes(sessionPhase)
  )
    return (
      <p role="status" className="p-6">
        {t("Checking your session…")}
      </p>
    );
  if (route.access !== "public" && sessionPhase === "error") return null;
  const access = getRouteAccess(session, route);
  if (access === "allowed") return children;

  const destination =
    access === "login"
      ? "/login"
      : access === "expired"
        ? "/session-expired"
        : "/access-denied";
  return (
    <Navigate
      to={destination}
      replace
      state={{ from: location.pathname + location.search + location.hash }}
    />
  );
}
