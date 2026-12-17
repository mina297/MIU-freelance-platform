import { matchRoutes } from "react-router-dom";
import { routeConfig } from "../../app/routeConfig.js";
import {
  getRouteAccess,
  isActiveUser,
  ROLES,
} from "../../features/auth/session.js";
import { studentDashboardNavigation } from "../../features/dashboards/student/studentDashboardNavigation.js";
import { clientDashboardNavigation } from "../../features/dashboards/client/clientDashboardNavigation.js";
import { adminDashboardSections } from "../../features/dashboards/governance/adminNavigation.js";
import { settingsTabs } from "../../features/profiles/freelancerSettingsModel.js";

// An active Super Admin on /admin uses the shared workspace shell. The public
// /SuperAdmin preview and every other role keep their existing layouts.
export function usesAdminWorkspaceShell(session, pathname) {
  return (
    session.status === "authenticated" &&
    isActiveUser(session.user) &&
    session.user.role === ROLES.SUPER_ADMIN &&
    pathname.toLowerCase() === "/admin"
  );
}
export function adminNavigationItems() {
  return adminDashboardSections.map(([id, label, icon]) =>
    id === "overview"
      ? { to: "/admin", label, icon }
      : { to: `/admin?section=${id}`, label, icon, section: id },
  );
}

// Settings temporarily replace workspace destinations only for the active owner.
export function studentSettingsNavigation(session, location) {
  const params = new URLSearchParams(location.search);
  if (
    session.status !== "authenticated" ||
    !isActiveUser(session.user) ||
    session.user.role !== "student" ||
    !params.has("settings") ||
    params.get("view") === "public"
  )
    return null;
  if (
    !["/profile", `/students/${encodeURIComponent(session.user.id)}`].includes(
      location.pathname,
    )
  )
    return null;
  const selected = settingsTabs.some(({ id }) => id === params.get("settings"))
    ? params.get("settings")
    : "account";
  const profileQuery = new URLSearchParams(params);
  profileQuery.delete("settings");
  return {
    selected,
    backTo: `${location.pathname}${profileQuery.size ? `?${profileQuery}` : ""}`,
    items: settingsTabs.map(({ id, label }) => {
      const query = new URLSearchParams(params);
      query.set("settings", id);
      return {
        to: `${location.pathname}?${query}`,
        label,
        settingsSection: id,
      };
    }),
  };
}

export const NAVIGATION_STORAGE_KEY = "miu.navigation-layout";
export function readNavigationLayout(storage) {
  try {
    return storage?.getItem(NAVIGATION_STORAGE_KEY) === "side" ? "side" : "top";
  } catch {
    return "top";
  }
}
export function saveNavigationLayout(storage, value) {
  if (!["top", "side"].includes(value)) return false;
  try {
    storage?.setItem(NAVIGATION_STORAGE_KEY, value);
    return Boolean(storage);
  } catch {
    return false;
  }
}
export function usesApplicationNavigation(session, pathname) {
  if (session.status !== "authenticated" || !isActiveUser(session.user))
    return false;
  const route = matchRoutes(routeConfig, pathname)?.at(-1)?.route;
  if (!route || getRouteAccess(session, route) !== "allowed") return false;
  if (route.layout === "onboarding") return false;
  return (
    route.access !== "public" ||
    [
      "/projects",
      "/services",
      "/freelancers",
      "/recommendations",
      "/help",
      "/support/contact",
      "/students",
      "/clients",
    ].some((path) => pathname === path || pathname.startsWith(`${path}/`))
  );
}
const publicWork = [
  "/projects",
  "/services",
  "/freelancers",
  "/recommendations",
  "/support/contact",
];
export function navigationItems(session) {
  const priority = [
    `/${session.user?.role}/dashboard`,
    `/${session.user?.role}/orders`,
    session.user?.role === "student"
      ? "/student/proposals"
      : "/client/projects",
    session.user?.role === "student" ? "/student/services" : "/services",
    "/projects",
    "/admin",
  ];
  const items = routeConfig
    .filter(
      (route) =>
        route.path !== "*" &&
        !route.path.includes(":") &&
        route.showInNavigation !== false &&
        (route.access !== "public" || publicWork.includes(route.path)) &&
        getRouteAccess(session, route) === "allowed",
    )
    .sort(
      (a, b) =>
        (priority.includes(a.path) ? priority.indexOf(a.path) : 99) -
        (priority.includes(b.path) ? priority.indexOf(b.path) : 99),
    )
    .map((route) => ({
      to: route.path,
      label:
        route.path === "/client/projects/new"
          ? "Post a project"
          : route.path.endsWith("/dashboard")
            ? "Overview"
            : route.path.endsWith("/orders")
              ? "Orders"
              : route.title,
    }));
  const dashboardPath = `/${session.user?.role}/dashboard`;
  const dashboardSections = {
    student: studentDashboardNavigation,
    client: clientDashboardNavigation,
  }[session.user?.role];
  if (dashboardSections && items.some(({ to }) => to === dashboardPath)) {
    items.splice(
      5,
      0,
      ...dashboardSections
        .slice(1)
        .filter(([section]) => section !== "profile")
        .map(([section, label]) => ({
          to: `${dashboardPath}?section=${section}`,
          label,
          section,
        })),
    );
  }
  return items;
}
