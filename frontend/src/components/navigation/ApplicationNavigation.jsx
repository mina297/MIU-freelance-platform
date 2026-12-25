import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  BriefcaseBusiness,
  LayoutDashboard,
  FileText,
  Wallet,
  ShieldCheck,
  Bell,
  Menu,
  Check,
  LogOut,
  SlidersHorizontal,
  UserRound,
  HelpCircle,
  Store,
  Users,
  Clock,
  CircleCheck,
  Settings,
  Eye,
  UserCog,
  ArrowLeft,
} from "lucide-react";
import { useAuth } from "../../hooks/useAuth.js";
import { useLanguage } from "../../i18n/LanguageContext.js";
import ThemeToggle from "../../theme/ThemeToggle.jsx";
import Dropdown from "../ui/Dropdown.jsx";
import Modal from "../ui/Modal.jsx";
import logo from "../../assets/figma/miu-anniversary-logo.png";
import {
  useNavigationLayout,
  ApplicationShellContext,
} from "./NavigationContext.js";
import {
  adminNavigationItems,
  navigationItems,
  usesAdminWorkspaceShell,
  usesApplicationNavigation,
  studentSettingsNavigation,
} from "./navigationModel.js";
import { ADMIN_PRIMARY_SECTION_COUNT } from "../../features/dashboards/governance/adminNavigation.js";
import "./publicHeader.css";
import "./application-navigation.css";
import "./publicHeaderAppearance.css";
import "./applicationHeaderAppearance.css";
import useScrollHeader from "./useScrollHeader.js";
import AccountAvatar from "./AccountAvatar.jsx";
import SettingsSectionLink from "./SettingsSectionLink.jsx";
import { settingsSectionHeadings } from "../../features/profiles/freelancerSettingsModel.js";
import { useNotifications } from "../../features/communication/useNotifications.js";

const PAYMENTS_PATH = "/payments";
const DASHBOARD_THEME_ROLES = new Set(["student", "client", "super_admin"]);

function iconFor(path) {
  const settingsSection = new URLSearchParams(path.split("?")[1]).get(
    "settings",
  );
  if (settingsSection)
    return (
      {
        account: UserRound,
        professional: BriefcaseBusiness,
        security: ShieldCheck,
        notifications: Bell,
        privacy: Eye,
        payments: Wallet,
        preferences: SlidersHorizontal,
        management: UserCog,
      }[settingsSection] ?? Settings
    );
  if (path === "/help") return HelpCircle;
  if (path.includes("section=applications")) return FileText;
  if (path.includes("section=jobs")) return BriefcaseBusiness;
  if (path.includes("section=applicants")) return Users;
  if (path.includes("section=active")) return Clock;
  if (path.includes("section=completed")) return CircleCheck;
  if (path.includes("section=profile")) return UserRound;
  if (path.includes("section=settings")) return Settings;
  if (path.includes("dashboard")) return LayoutDashboard;
  if (path.includes("payment")) return Wallet;
  if (
    path.includes("admin") ||
    path.includes("committee") ||
    path.includes("verify")
  )
    return ShieldCheck;
  if (path.includes("service")) return Store;
  if (path.includes("freelancer")) return Users;
  if (path.includes("notification")) return Bell;
  if (path.includes("profile")) return UserRound;
  if (path.includes("proposal")) return FileText;
  return BriefcaseBusiness;
}
// These pages rely on the layout for their main landmark; the others render their own.
const LAYOUT_MAIN = /^\/(services|services\/(?!new$)[^/]+|freelancers|help(\/[^/]+)?|profile\/edit|reviews\/new)\/?$/;

export default function ApplicationNavigation({ children }) {
  const notifications = useNotifications();
  const { session, logout } = useAuth();
  const { t, language, setLanguage } = useLanguage();
  const location = useLocation();
  const navigate = useNavigate();
  const { layout, setLayout } = useNavigationLayout();
  const [drawer, setDrawer] = useState(null);
  const adminShell = usesAdminWorkspaceShell(session, location.pathname);
  const adminWorkspace =
    !adminShell &&
    ["/admin", "/superadmin"].includes(location.pathname.toLowerCase());
  const active =
    !adminWorkspace && usesApplicationNavigation(session, location.pathname);
  const landingHeader = layout === "top";
  const drawerOpen = active && drawer === location.key;
  const header = useScrollHeader({
    enabled: active,
    routeKey: location.key,
    keepVisible: drawerOpen,
    desktopSidebar: layout === "side",
  });
  if (drawer !== null && drawer !== location.key) setDrawer(null);
  useEffect(() => {
    const media = window.matchMedia("(min-width: 1280px)");
    const close = () => {
      if (media.matches) setDrawer(null);
    };
    media.addEventListener("change", close);
    return () => media.removeEventListener("change", close);
  }, []);
  const links = adminShell ? adminNavigationItems() : navigationItems(session);
  const profileSettings = studentSettingsNavigation(session, location);
  const navigationLabel = profileSettings
    ? "Settings sections"
    : "Main navigation";
  const sectionLinks = links.filter((item) => item.section);
  const helpLink = { to: "/help", label: "Help Center" };
  // Settings has its own entry points and is intentionally kept out of "More".
  const moreLinks = (
    profileSettings
      ? []
      : adminShell
        ? links.slice(ADMIN_PRIMARY_SECTION_COUNT)
        : [...sectionLinks, helpLink]
  ).filter((item) => item.section !== "settings");
  const routeLinks = links.filter(
    (item) => !item.section && item.to !== "/help",
  );
  const mainRouteLinks = routeLinks.slice(0, 5);
  const paymentsLink = routeLinks.find(({ to }) => to === PAYMENTS_PATH);
  const primaryLinks =
    profileSettings?.items ??
    (adminShell
      ? links.slice(0, ADMIN_PRIMARY_SECTION_COUNT)
      : paymentsLink && !mainRouteLinks.includes(paymentsLink)
        ? [...mainRouteLinks, paymentsLink]
        : mainRouteLinks);
  function renderLinks(close = () => {}, items = links) {
    return items.map(({ to, label, section, settingsSection, icon }) => {
      const Icon = icon ?? iconFor(to);
      const targetPath = to.split("?")[0];
      const requestedSection = new URLSearchParams(location.search).get(
        "section",
      );
      const currentSection = sectionLinks.some(
        (item) => item.section === requestedSection,
      )
        ? requestedSection
        : "overview";
      const isActive = settingsSection
        ? profileSettings?.selected === settingsSection
        : location.pathname === targetPath &&
          (!sectionLinks.some((item) => item.to.split("?")[0] === targetPath) ||
            currentSection === (section ?? "overview"));
      const headings = settingsSectionHeadings[settingsSection] ?? [];
      if (headings.length > 1)
        return (
          <SettingsSectionLink
            key={`${to}:${location.key}`}
            to={to}
            active={isActive}
            onNavigate={close}
            linkClassName={landingHeader ? "public-nav-link" : undefined}
            section={settingsSection}
            label={label}
            icon={Icon}
            headings={headings}
          />
        );
      return (
        <Link
          key={to}
          to={to}
          aria-current={isActive ? "page" : undefined}
          title={t(label)}
          data-settings-section={settingsSection}
          onClick={close}
          className={
            `${landingHeader ? "public-nav-link" : ""}${isActive ? " active" : ""}`.trim() ||
            undefined
          }
        >
          <Icon size={21} aria-hidden="true" />
          <span>{t(label)}{to === "/notifications" && notifications.unreadCount > 0 ? ` (${notifications.unreadCount})` : ""}</span>
        </Link>
      );
    });
  }
  // Student, client and Super Admin workspaces share one dashboard theme.
  const dashboardWorkspace =
    active && DASHBOARD_THEME_ROLES.has(session.user.role);
  const dashboardHome =
    dashboardWorkspace &&
    (adminShell || location.pathname === `/${session.user.role}/dashboard`);
  return (
    <ApplicationShellContext.Provider value={active}>
      <div
        className={active ? "application-shell" : undefined}
        data-navigation-layout={active ? layout : undefined}
        data-profile-settings={active && profileSettings ? "" : undefined}
        data-dashboard-workspace={dashboardWorkspace ? "" : undefined}
        data-dashboard-home={dashboardHome ? "" : undefined}
      >
        {active && (
          <header
            ref={header}
            className={`application-navigation scroll-header${landingHeader ? " public-header application-navigation--landing" : ""}`}
          >
            <a
              className="application-navigation__skip"
              href="#application-route-content"
            >
              {t("Skip to content")}
            </a>
            <Link
              className={`application-navigation__brand${landingHeader ? " public-brand" : ""}`}
              to="/"
              aria-label={t("MIU Freelance home")}
            >
              <img
                src={logo}
                alt={t("Misr International University")}
                width="120"
                height="60"
              />
            </Link>
            {profileSettings && (
              <Link
                className="application-settings-context"
                to={profileSettings.backTo}
                aria-label={`${t("Profile settings")} · ${t("Back to Profile")}`}
                title={`${t("Profile settings")} · ${t("Back to Profile")}`}
              >
                <Settings size={20} aria-hidden="true" />
                <span>
                  <strong>{t("Profile settings")}</strong>
                  <small>{t("Back to Profile")}</small>
                </span>
                <ArrowLeft
                  size={15}
                  className="application-settings-context__back"
                  aria-hidden="true"
                />
              </Link>
            )}
            <nav
              className={`application-navigation__links${landingHeader ? " public-navigation" : ""}`}
              aria-label={t(navigationLabel)}
            >
              {renderLinks(undefined, primaryLinks)}
              {moreLinks.length > 0 && (
                <Dropdown
                  key={location.key}
                  label={
                    <span className="application-navigation__more-label">
                      {t("More navigation")}
                    </span>
                  }
                  openOnHover={false}
                  triggerProps={{ title: t("More navigation") }}
                  className="application-navigation__sections"
                >
                  {(close) => (
                    <nav aria-label={t("More navigation")}>
                      {renderLinks(close, moreLinks)}
                    </nav>
                  )}
                </Dropdown>
              )}
            </nav>
            <div
              className={`application-navigation__utilities${landingHeader ? " public-header-tools" : ""}`}
            >
              {!profileSettings && (
                <>
                  <div className="application-navigation__tools">
                    <Dropdown
                      key={`appearance-${location.key}`}
                      className="public-preferences"
                      label={
                        <>
                          <SlidersHorizontal size={19} aria-hidden="true" />
                          <span className="public-control-label">
                            {t("Appearance settings")}
                          </span>
                        </>
                      }
                    >
                      {(close) => (
                        <div className="public-preferences-content">
                          <div className="application-preferences__row">
                            <span>{t("Appearance")}</span>
                            <ThemeToggle />
                          </div>
                          <div className="application-preferences__row">
                            <span>{t("Language")}</span>
                            <button
                              type="button"
                              className="theme-toggle application-language-toggle"
                              aria-label={`${t("Language")}: العربية`}
                              aria-pressed={language === "ar"}
                              title={language === "ar" ? "English" : "العربية"}
                              onClick={() =>
                                setLanguage(language === "ar" ? "en" : "ar")
                              }
                            >
                              <span
                                className="theme-toggle-track"
                                dir="ltr"
                                aria-hidden="true"
                              >
                                <span lang="en">EN</span>
                                <span lang="en">AR</span>
                              </span>
                            </button>
                          </div>
                          <div className="application-preferences__divider" role="separator" />
                          <fieldset>
                            <legend>{t("Navigation layout")}</legend>
                            {[
                              ["top", "Top navigation"],
                              ["side", "Side navigation"],
                            ].map(([value, label]) => (
                              <label key={value} className="navigation-choice">
                                <input
                                  type="radio"
                                  name="navigation-layout"
                                  value={value}
                                  checked={layout === value}
                                  onChange={(event) => {
                                    const trigger = event.currentTarget
                                      .closest(".public-preferences")
                                      ?.querySelector(".disclosure-trigger");
                                    trigger?.focus({ preventScroll: true });
                                    close();
                                    setLayout(value);
                                  }}
                                />
                                <span className="navigation-choice__card">
                                  <span
                                    className={`navigation-miniature navigation-miniature--${value}`}
                                    aria-hidden="true"
                                  >
                                    <i />
                                    <b />
                                    <em />
                                  </span>
                                  <span className="navigation-choice__caption">
                                    {t(label)}
                                    <Check size={14} aria-hidden="true" />
                                  </span>
                                </span>
                              </label>
                            ))}
                          </fieldset>
                        </div>
                      )}
                    </Dropdown>
                  </div>
                  <Dropdown
                    key={location.key}
                    className={`application-account${landingHeader ? " public-account-menu" : ""}`}
                    label={
                      <>
                        <AccountAvatar user={session.user} />
                        <span className="application-account__label">
                          {t("Account menu")}
                        </span>
                      </>
                    }
                  >
                    {(close) => (
                      <div className="application-account__content">
                        <div className="application-account__identity">
                          <AccountAvatar user={session.user} />
                          <div>
                            <small>{t("My workspace")}</small>
                            <strong>{session.user.displayName}</strong>
                          </div>
                        </div>
                        <nav aria-label={t("More navigation")}>
                          {["student", "client"].includes(
                            session.user.role,
                          ) && (
                            <Link to="/profile" onClick={close}>
                              <UserRound size={21} aria-hidden="true" />
                              <span>{t("My profile")}</span>
                            </Link>
                          )}
                          {renderLinks(
                            close,
                            routeLinks
                              .slice(5)
                              .filter(
                                ({ to }) =>
                                  to !== "/profile/edit" && to !== PAYMENTS_PATH,
                              ),
                          )}
                        </nav>
                        <button
                          type="button"
                          onClick={() => {
                            close();
                            logout();
                            navigate("/", { replace: true });
                          }}
                        >
                          <LogOut size={17} aria-hidden="true" />
                          {t("Sign out")}
                        </button>
                      </div>
                    )}
                  </Dropdown>
                </>
              )}
              <button
                className={`application-navigation__mobile-toggle${landingHeader ? " public-mobile-menu" : ""}`}
                type="button"
                aria-label={t("Open navigation")}
                aria-haspopup="dialog"
                aria-expanded={drawerOpen}
                onClick={() => setDrawer(location.key)}
              >
                <Menu size={24} />
              </button>
            </div>
          </header>
        )}
        <div
          id={active ? "application-route-content" : undefined}
          role={active && LAYOUT_MAIN.test(location.pathname) ? "main" : undefined}
          tabIndex={active ? -1 : undefined}
          className={active ? "application-shell__content" : undefined}
        >
          {children}
        </div>
        {active && (
          <Modal
            open={drawerOpen}
            onClose={() => setDrawer(null)}
            title={t(navigationLabel)}
            closeOnBackdrop
            className="application-drawer"
          >
            <nav aria-label={t(navigationLabel)}>
              {renderLinks(
                () => setDrawer(null),
                profileSettings?.items ?? [
                  ...links.filter((item) => item.to !== "/help"),
                  helpLink,
                ],
              )}
            </nav>
          </Modal>
        )}
      </div>
    </ApplicationShellContext.Provider>
  );
}
