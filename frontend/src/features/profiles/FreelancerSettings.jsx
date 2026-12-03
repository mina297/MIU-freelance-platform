import { useContext, useEffect, useState } from "react";
import { ApplicationShellContext } from "../../components/navigation/NavigationContext.js";
import { Link, useLocation } from "react-router-dom";
import {
  ArrowLeft,
  UserRound,
  BriefcaseBusiness,
  ShieldCheck,
  Bell,
  Eye,
  EyeOff,
  Wallet,
  SlidersHorizontal,
  UserCog,
  Download,
  LogOut,
  LockKeyhole,
  Monitor,
} from "lucide-react";
import { useAuth } from "../../hooks/useAuth.js";
import { useTheme } from "../../theme/ThemeContext.js";
import { useLanguage } from "../../i18n/LanguageContext.js";
import Button from "../../components/ui/Button.jsx";
import Input from "../../components/ui/Input.jsx";
import Select from "../../components/ui/Select.jsx";
import Checkbox from "../../components/ui/Checkbox.jsx";
import Modal from "../../components/ui/Modal.jsx";
import ProfileTabs from "./components/ProfileTabs.jsx";
import ProfileEditPage from "./ProfileEditPage.jsx";
import PortfolioSection from "./components/PortfolioSection.jsx";
import { ownsProfile } from "./utils/profileOwnership.js";
import { getResolvedPortfolioItems } from "./utils/portfolioStorage.js";
import {
  accountExport,
  defaultSettings,
  loadSettings,
  notificationGroups,
  notificationGroupIds,
  notificationDescriptions,
  privacyLabels,
  sampleMethods,
  saveSettingsSection,
  settingsTabs,
  settingsSectionHeadings,
  validateSettingsSection,
} from "./freelancerSettingsModel.js";
import { passwordError } from "../auth/mockAuth.js";
import "./freelancerSettings.css";

const sectionIcons = {
  account: UserRound,
  professional: BriefcaseBusiness,
  security: ShieldCheck,
  notifications: Bell,
  privacy: Eye,
  payments: Wallet,
  preferences: SlidersHorizontal,
  management: UserCog,
};

function SettingsCard({ title, children, className = "", icon: Icon, id }) {
  const { t } = useLanguage();
  return (
    <section
      className={`profile-card settings-card${id ? " settings-anchor" : ""} ${className}`.trim()}
      id={id}
      tabIndex={id ? -1 : undefined}
      aria-labelledby={id ? `${id}-heading` : undefined}
    >
      {Icon ? (
        <div className="settings-card-title">
          <Icon size={20} aria-hidden="true" />
          <h3 id={id ? `${id}-heading` : undefined}>{t(title)}</h3>
        </div>
      ) : (
        <h3 id={id ? `${id}-heading` : undefined}>{t(title)}</h3>
      )}
      {children}
    </section>
  );
}

function ToggleRows({ value, labels, update, descriptions }) {
  const { t } = useLanguage();
  return (
    <div className="settings-toggles">
      {Object.entries(labels).map(([key, label]) => (
        <div className="settings-toggle settings-toggle--switch" key={key}>
          <Checkbox
            label={t(label)}
            helperText={descriptions ? t(descriptions[key]) : undefined}
            className="settings-switch-control"
            role="switch"
            checked={value[key]}
            onChange={(event) => update(key, event.target.checked)}
          />
        </div>
      ))}
    </div>
  );
}

export default function FreelancerSettings({
  profile,
  section = "account",
  onSectionChange,
  onBack,
  onProfileSaved,
}) {
  const auth = useAuth();
  if (!ownsProfile(auth.session, profile.id, "student")) return null;
  return (
    <SettingsWorkspace
      key={profile.id}
      {...{ profile, section, onSectionChange, onBack, onProfileSaved, auth }}
    />
  );
}

function SettingsWorkspace({
  profile,
  section,
  onSectionChange,
  onBack,
  onProfileSaved,
  auth,
}) {
  const inApplicationShell = useContext(ApplicationShellContext);
  const { hash, key: locationKey } = useLocation();
  useEffect(() => {
    const target = hash.slice(1);
    if (
      !(settingsSectionHeadings[section] ?? []).some(({ id }) => id === target)
    )
      return;
    const frame = requestAnimationFrame(() =>
      document.getElementById(target)?.focus({ preventScroll: true }),
    );
    return () => cancelAnimationFrame(frame);
  }, [hash, section, locationKey]);
  const { t, language, setLanguage } = useLanguage();
  const { appearance, theme, setAppearance } = useTheme();
  const [initial] = useState(() => {
    try {
      return { data: loadSettings(profile.id), error: "" };
    } catch (error) {
      return { data: defaultSettings(), error: error.message };
    }
  });
  const [saved, setSaved] = useState(initial.data);
  const [loadError, setLoadError] = useState(initial.error);
  const [drafts, setDrafts] = useState(() => ({
    ...initial.data,
    preferences: {
      ...initial.data.preferences,
      language,
      appearance: appearance ?? theme,
    },
  }));
  const [messages, setMessages] = useState({});
  const [errors, setErrors] = useState({});
  const [confirmation, setConfirmation] = useState(null);
  const [confirmText, setConfirmText] = useState("");
  const [method, setMethod] = useState(sampleMethods[0].id);
  const [contactEdit, setContactEdit] = useState({
    email: false,
    phone: false,
  });
  const current =
    settingsTabs.find((tab) => tab.id === section) ?? settingsTabs[0];
  const SectionIcon = sectionIcons[current.id];
  const SectionHeading = inApplicationShell ? "h1" : "h2";
  const notify = (id, text, error = false) =>
    setMessages((previous) => ({ ...previous, [id]: { text, error } }));
  function reloadSavedSettings() {
    try {
      const data = loadSettings(profile.id);
      setSaved(data);
      setDrafts(data);
      setLoadError("");
      setErrors({});
    } catch (error) {
      setLoadError(error.message);
    }
  }
  function update(id, key, value) {
    setDrafts((previous) => ({
      ...previous,
      [id]: { ...previous[id], [key]: value },
    }));
    setMessages((previous) => ({ ...previous, [id]: null }));
  }
  function save(id, value = drafts[id]) {
    const nextErrors = validateSettingsSection(id, value);
    setErrors((previous) => ({ ...previous, [id]: nextErrors }));
    if (Object.keys(nextErrors).length) {
      notify(id, "Fix the highlighted fields before saving.", true);
      return false;
    }
    try {
      const result = saveSettingsSection(auth.session, id, value);
      setSaved((previous) => ({ ...previous, [id]: result }));
      setDrafts((previous) => ({ ...previous, [id]: result }));
      if (id === "preferences") {
        setLanguage(value.language);
        setAppearance?.(value.appearance);
      }
      notify(id, "Changes saved locally in this browser.");
      return true;
    } catch (error) {
      notify(
        id,
        error.message || "Could not save changes. Please retry.",
        true,
      );
      return false;
    }
  }
  function cancel(id) {
    setDrafts((previous) => ({ ...previous, [id]: { ...saved[id] } }));
    setErrors((previous) => ({ ...previous, [id]: {} }));
    notify(id, "Unsaved changes discarded.");
  }
  function saveToggle(id, key, value) {
    try {
      // Save just the switch; unrelated form drafts and global preferences stay put.
      const currentSaved = loadSettings(profile.id)[id];
      const result = saveSettingsSection(auth.session, id, {
        ...currentSaved,
        [key]: value,
      });
      setSaved((previous) => ({ ...previous, [id]: result }));
      setDrafts((previous) => ({
        ...previous,
        [id]: { ...previous[id], [key]: value },
      }));
      notify(`${id}-toggle`, "Changes saved locally in this browser.");
      if (id === "privacy") onProfileSaved?.();
    } catch (error) {
      notify(
        `${id}-toggle`,
        error.message || "Could not save changes. Please retry.",
        true,
      );
    }
  }
  const field = (id, key, label, props = {}) => (
    <Input
      key={key}
      label={t(label)}
      value={drafts[id][key]}
      error={t(errors[id]?.[key])}
      maxLength={500}
      onChange={(event) => update(id, key, event.target.value)}
      {...props}
    />
  );
  const choice = (id, key, label, options) => (
    <Select
      label={t(label)}
      value={drafts[id][key]}
      error={t(errors[id]?.[key])}
      onChange={(event) => update(id, key, event.target.value)}
    >
      {options.map(([value, text]) => (
        <option key={value} value={value}>
          {t(text)}
        </option>
      ))}
    </Select>
  );
  const feedback = (id) =>
    messages[id] && (
      <p
        role={messages[id].error ? "alert" : "status"}
        className={messages[id].error ? "settings-error" : "settings-success"}
      >
        {t(messages[id].text)}
      </p>
    );
  const actions = (id) => (
    <>
      {feedback(id)}
      <div className="settings-actions">
        <Button variant="outline" onClick={() => cancel(id)}>
          {t("Cancel")}
        </Button>
        <Button type="submit">{t("Save changes")}</Button>
      </div>
    </>
  );
  function confirm() {
    if (confirmation === "sessions") {
      auth.logout();
      return;
    }
    if (["delete", "deactivate"].includes(confirmation)) {
      if (!save("management", { request: confirmation })) return;
      notify(
        "management",
        "Simulation recorded. Your local account and data remain available; no backend action was performed.",
      );
    }
    if (confirmation?.startsWith("remove:")) {
      const id = confirmation.slice(7);
      const methods = drafts.payments.methods.filter((entry) => entry !== id);
      update("payments", "methods", methods);
      if (drafts.payments.preferred === id) update("payments", "preferred", "");
    }
    setConfirmation(null);
    setConfirmText("");
  }
  function download() {
    try {
      const content = accountExport(
        auth.session,
        profile,
        saved,
        getResolvedPortfolioItems(profile.id),
      );
      const url = URL.createObjectURL(
        new Blob([JSON.stringify(content, null, 2)], {
          type: "application/json",
        }),
      );
      const link = document.createElement("a");
      link.href = url;
      link.download = "miu-local-account-data.json";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      notify(
        "management",
        "Local account data exported. Passwords and other accounts are excluded.",
      );
    } catch (error) {
      notify("management", error.message, true);
    }
  }
  const completionFields = [
    profile.profileImage,
    profile.displayName,
    profile.headline,
    profile.shortBio,
    profile.skills?.length,
    profile.languages?.length,
    profile.availability,
    profile.fieldOfStudy,
    profile.experience,
    profile.rateEGP,
  ];
  const completion = Math.round(
    (completionFields.filter(Boolean).length / completionFields.length) * 100,
  );
  return (
    <div className="freelancer-settings" data-settings-view={current.id}>
      {!inApplicationShell && (
        <div className="settings-heading">
          <div>
            <p className="profile-muted">
              {t("Your workspace, your preferences")}
            </p>
            <h1 tabIndex={-1} data-settings-title>
              {t("Profile settings")}
            </h1>
          </div>
          <Button variant="outline" onClick={onBack}>
            <ArrowLeft size={16} aria-hidden="true" />
            {t("Back to Profile")}
          </Button>
        </div>
      )}
      {loadError && (
        <div role="alert" className="settings-error">
          <p>
            {t(loadError)}{" "}
            {t(
              "Your saved data was not overwritten. Retry after restoring browser storage.",
            )}
          </p>
          <Button variant="outline" onClick={reloadSavedSettings}>
            {t("Reload saved settings")}
          </Button>
        </div>
      )}
      {!inApplicationShell && (
        <div className="student-profile-tabs">
          <ProfileTabs
            tabs={settingsTabs}
            activeTabId={current.id}
            onTabSelect={onSectionChange}
            label="Settings sections"
            revealActive
          />
        </div>
      )}
      <div className="settings-section-title">
        <SectionIcon size={22} aria-hidden="true" />
        <SectionHeading
          tabIndex={-1}
          data-settings-title={inApplicationShell ? "" : undefined}
        >
          {t(current.label)}
        </SectionHeading>
      </div>
      {settingsTabs.map(({ id, label }) => (
        <div
          key={id}
          hidden={current.id !== id}
          role={inApplicationShell ? "region" : "tabpanel"}
          id={`profile-panel-${id}`}
          aria-labelledby={inApplicationShell ? undefined : `profile-tab-${id}`}
          aria-label={inApplicationShell ? t(label) : undefined}
        >
          {id === "account" && (
            <div className="settings-stack">
              <ProfileEditPage
                embedded
                section="account"
                profileId={profile.id}
                role="student"
                onSaved={onProfileSaved}
              />
              <SettingsCard
                title="Contact and personal details"
                id="account-contact"
              >
                <form
                  noValidate
                  onSubmit={(event) => {
                    event.preventDefault();
                    save(id);
                  }}
                >
                  <div className="settings-grid">
                    <Input
                      label={t("Current email address")}
                      value={auth.accountInformation?.email ?? ""}
                      readOnly
                      helperText={t("Your existing local sign-in email.")}
                    />
                    {field(id, "username", "Username", {
                      autoComplete: "username",
                    })}
                    {field(id, "country", "Country")}
                    {field(id, "city", "City")}
                    {field(id, "dateOfBirth", "Date of birth (optional)", {
                      type: "date",
                      min: "1900-01-01",
                      max: new Date().toISOString().slice(0, 10),
                    })}
                  </div>
                  <p className="profile-muted">
                    {t(
                      "Email and phone changes are local requests only. They do not change your sign-in credentials or send verification messages.",
                    )}
                  </p>
                  <div className="settings-grid">
                    <div>
                      {field(id, "email", "Requested email address", {
                        type: "email",
                        disabled: !contactEdit.email,
                      })}
                      <Button
                        variant="ghost"
                        onClick={() =>
                          setContactEdit((previous) => ({
                            ...previous,
                            email: true,
                          }))
                        }
                      >
                        {t("Change email")}
                      </Button>
                    </div>
                    <div>
                      {field(id, "phone", "Phone number", {
                        type: "tel",
                        disabled: !contactEdit.phone,
                      })}
                      <Button
                        variant="ghost"
                        onClick={() =>
                          setContactEdit((previous) => ({
                            ...previous,
                            phone: true,
                          }))
                        }
                      >
                        {t("Change phone number")}
                      </Button>
                    </div>
                  </div>
                  <p className="profile-muted">
                    {t(
                      "Username is a local display preference; uniqueness is not checked.",
                    )}
                  </p>
                  {actions(id)}
                </form>
              </SettingsCard>
            </div>
          )}
          {id === "professional" && (
            <div className="settings-stack">
              <SettingsCard
                title="Profile completion"
                id="professional-completion"
              >
                <div className="settings-completion">
                  <progress
                    value={completion}
                    max="100"
                    aria-label={t("Profile completion")}
                  />
                  <strong>{completion}%</strong>
                </div>
                <p className="profile-muted">
                  {t(
                    "Based on saved profile fields. Portfolio changes save independently.",
                  )}
                </p>
              </SettingsCard>
              <ProfileEditPage
                embedded
                section="professional"
                profileId={profile.id}
                role="student"
                onSaved={onProfileSaved}
              />
              <SettingsCard title="Portfolio" id="professional-portfolio">
                <PortfolioSection
                  studentId={profile.id}
                  isOwner
                  onPortfolioChange={onProfileSaved}
                />
              </SettingsCard>
            </div>
          )}
          {id === "security" && (
            <div className="settings-security">
              {current.id === "security" && (
                <PasswordSettings changePassword={auth.changeOwnPassword} />
              )}
              <SettingsCard
                title="Security preferences"
                id="security-preferences"
                icon={ShieldCheck}
                className="settings-security-preferences"
              >
                <div className="settings-instant-preferences">
                  <ToggleRows
                    descriptions={{
                      twoFactor:
                        "Preview an extra sign-in check. Two-factor authentication is not active in this demo.",
                      securityNotifications:
                        "Save a preference for sign-in and password alerts. No notifications are sent in this demo.",
                    }}
                    value={drafts.security}
                    labels={{
                      twoFactor: "Two-factor authentication preview",
                      securityNotifications: "Security notifications",
                    }}
                    update={(key, value) => saveToggle(id, key, value)}
                  />
                  {feedback(`${id}-toggle`)}
                </div>
              </SettingsCard>
              <SettingsCard
                title="Login activity and active sessions"
                id="security-sessions"
                className="settings-security-sessions"
              >
                <div className="settings-session">
                  <span className="settings-session-device">
                    <Monitor size={20} aria-hidden="true" />
                  </span>
                  <div>
                    <strong>{t("This browser · current session")}</strong>
                    <p>
                      {t(
                        "Only this browser session is available. Other devices are not tracked in this demo.",
                      )}
                    </p>
                  </div>
                </div>
                <Button
                  className="settings-session-logout"
                  variant="outline"
                  onClick={() => setConfirmation("sessions")}
                >
                  <LogOut size={16} aria-hidden="true" />
                  {t("Log out from all devices (demo)")}
                </Button>
              </SettingsCard>
            </div>
          )}
          {id === "notifications" && (
            <div className="settings-stack">
              <p className="profile-muted">
                {t(
                  "Changes save automatically in this browser. Notification delivery is simulated.",
                )}
              </p>
              {notificationGroups.map(([title, labels]) => (
                <SettingsCard
                  key={title}
                  title={title}
                  id={notificationGroupIds[title]}
                >
                  <ToggleRows
                    descriptions={notificationDescriptions}
                    value={drafts.notifications}
                    labels={Object.fromEntries(
                      labels.map((label) => [label, label]),
                    )}
                    update={(key, value) => saveToggle(id, key, value)}
                  />
                </SettingsCard>
              ))}
              {feedback(`${id}-toggle`)}
            </div>
          )}
          {id === "privacy" && (
            <SettingsCard title="Profile visibility" id="profile-visibility">
              <div className="settings-instant-preferences">
                <ToggleRows
                  value={drafts.privacy}
                  labels={privacyLabels}
                  update={(key, value) => saveToggle(id, key, value)}
                />
                <p className="profile-muted">
                  {t(
                    "Public profile, availability and contact controls affect the local public profile preview. Search indexing and message permissions are preferences only; no server enforcement is provided. Online and last-active history are not tracked.",
                  )}
                </p>
                {feedback(`${id}-toggle`)}
              </div>
            </SettingsCard>
          )}
          {id === "payments" && (
            <div className="settings-stack">
              <SettingsCard
                title="Saved payment and payout methods"
                id="payment-methods"
              >
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    save(id);
                  }}
                >
                  <p className="settings-notice">
                    {t(
                      "EGP only · fictional methods. No card numbers, bank details or payment credentials are collected. No real payouts are available.",
                    )}
                  </p>
                  {!drafts.payments.methods.length && (
                    <p>{t("No saved demo payment methods.")}</p>
                  )}
                  {drafts.payments.methods.map((methodId) => (
                    <div className="settings-method" key={methodId}>
                      <Wallet size={22} aria-hidden="true" />
                      <span>
                        {t(
                          sampleMethods.find((entry) => entry.id === methodId)
                            .label,
                        )}
                      </span>
                      <Button
                        variant="ghost"
                        onClick={() => setConfirmation(`remove:${methodId}`)}
                      >
                        {t("Remove")}
                      </Button>
                    </div>
                  ))}
                  <div className="settings-method">
                    <Select
                      label={t("Fictional method")}
                      value={method}
                      onChange={(event) => setMethod(event.target.value)}
                    >
                      {sampleMethods.map((entry) => (
                        <option key={entry.id} value={entry.id}>
                          {t(entry.label)}
                        </option>
                      ))}
                    </Select>
                    <Button
                      variant="outline"
                      disabled={drafts.payments.methods.includes(method)}
                      onClick={() =>
                        update(id, "methods", [
                          ...drafts.payments.methods,
                          method,
                        ])
                      }
                    >
                      {t("Add demo method")}
                    </Button>
                  </div>
                  {choice(id, "preferred", "Preferred payout method", [
                    ["", "No preferred method"],
                    ...drafts.payments.methods.map((methodId) => [
                      methodId,
                      sampleMethods.find((entry) => entry.id === methodId)
                        .label,
                    ]),
                  ])}
                  <p className="profile-muted">
                    {t("Payout account information")}:{" "}
                    {t(
                      sampleMethods.find(
                        (entry) => entry.id === drafts.payments.preferred,
                      )?.label ?? "No preferred method",
                    )}
                  </p>
                  {actions(id)}
                </form>
              </SettingsCard>
              <SettingsCard title="Notifications" id="payment-notifications">
                <ToggleRows
                  value={drafts.payments}
                  labels={{
                    transactionNotifications: "Transaction notifications",
                  }}
                  update={(key, value) => saveToggle(id, key, value)}
                />
                {feedback(`${id}-toggle`)}
              </SettingsCard>
              <SettingsCard title="Payout history" id="payment-history">
                <p>
                  {t(
                    "No payouts yet. This prototype does not create or transfer payout funds.",
                  )}
                </p>
                <p className="profile-muted">
                  {t(
                    "Existing order progress and EGP amounts remain available in Orders.",
                  )}
                </p>
                <Link className="profile-text-action" to="/student/orders">
                  {t("View orders")}
                </Link>
              </SettingsCard>
            </div>
          )}
          {id === "preferences" && (
            <div className="settings-stack">
              <SettingsCard
                title="Workspace preferences"
                id="preferences-workspace"
              >
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    save(id);
                  }}
                >
                  <div className="settings-grid">
                    {choice(id, "language", "Language", [
                      ["en", "English"],
                      ["ar", "Arabic"],
                    ])}
                    {choice(id, "appearance", "Appearance", [
                      ["light", "Light"],
                      ["dark", "Dark"],
                      ["system", "System"],
                    ])}
                    {choice(id, "timeZone", "Time zone", [
                      ["Africa/Cairo", "Africa/Cairo"],
                      ["UTC", "UTC"],
                      ["Asia/Riyadh", "Asia/Riyadh"],
                      ["Europe/London", "Europe/London"],
                    ])}
                    {choice(
                      id,
                      "dateFormat",
                      "Date format",
                      ["DD/MM/YYYY", "MM/DD/YYYY", "YYYY-MM-DD"].map(
                        (value) => [value, value],
                      ),
                    )}
                    <Input label={t("Currency")} value="EGP" readOnly />
                  </div>
                  <p className="profile-muted">
                    {t(
                      "Language and appearance use the shared website controls. Time zone and date format apply to the preview below.",
                    )}
                  </p>
                  <p className="settings-notice">
                    {t("Date preview")}:{" "}
                    {formatPreferenceDate(drafts.preferences)}
                  </p>
                  {actions(id)}
                </form>
              </SettingsCard>
              <SettingsCard
                title="Communication preferences"
                id="preferences-communication"
              >
                <ToggleRows
                  value={drafts.preferences}
                  labels={{
                    emailCommunication: "Email communication preferences",
                  }}
                  update={(key, value) => saveToggle(id, key, value)}
                />
                {feedback(`${id}-toggle`)}
              </SettingsCard>
            </div>
          )}
          {id === "management" && (
            <SettingsCard title="Manage your account">
              <div className="settings-stack">
                <div
                  id="management-data"
                  className="settings-anchor"
                  tabIndex={-1}
                  role="region"
                  aria-labelledby="management-data-heading"
                >
                  <h3 id="management-data-heading">
                    {t("Download account data")}
                  </h3>
                  <p className="profile-muted">
                    {t(
                      "Download your saved profile, portfolio and local settings as JSON.",
                    )}
                  </p>
                  <Button variant="outline" onClick={download}>
                    <Download size={16} aria-hidden="true" />
                    {t("Download account data")}
                  </Button>
                </div>
                <div
                  className="settings-danger settings-anchor"
                  id="management-actions"
                  tabIndex={-1}
                  role="region"
                  aria-labelledby="management-actions-heading"
                >
                  <h3 id="management-actions-heading">
                    {t("Account actions · simulation")}
                  </h3>
                  <p>
                    {t(
                      "Deactivate and delete record a local demo request only. They do not remove data, disable sign-in, or contact a server.",
                    )}
                  </p>
                  <div className="settings-actions">
                    <Button
                      variant="outline"
                      onClick={() => {
                        setConfirmation("deactivate");
                        setConfirmText("");
                      }}
                    >
                      {t("Deactivate account")}
                    </Button>
                    <Button
                      variant="destructive"
                      onClick={() => {
                        setConfirmation("delete");
                        setConfirmText("");
                      }}
                    >
                      {t("Delete account")}
                    </Button>
                  </div>
                </div>
                {saved.management.request && (
                  <p role="status">
                    {t("Last simulated request")}: {t(saved.management.request)}
                  </p>
                )}
                <Button
                  variant="outline"
                  onClick={() => setConfirmation("logout")}
                >
                  <LogOut size={16} aria-hidden="true" />
                  {t("Log out")}
                </Button>
                {feedback(id)}
              </div>
            </SettingsCard>
          )}
        </div>
      ))}
      <Modal
        open={Boolean(confirmation)}
        onClose={() => {
          setConfirmation(null);
          setConfirmText("");
        }}
        title={t(
          confirmation === "delete"
            ? "Confirm simulated deletion"
            : "Confirm action",
        )}
        description={t(
          confirmation?.startsWith("remove:")
            ? "Remove this fictional method from your draft, then save changes to persist it."
            : ["sessions", "logout"].includes(confirmation)
              ? "This signs out the current browser session only. Other devices cannot be managed in this frontend preview."
              : "This records a simulated request only. No account or saved data will be deleted or deactivated.",
        )}
        actions={
          <>
            <Button variant="outline" onClick={() => setConfirmation(null)}>
              {t("Cancel")}
            </Button>
            <Button
              variant="destructive"
              disabled={confirmation === "delete" && confirmText !== "DELETE"}
              onClick={() => {
                if (confirmation === "logout") auth.logout();
                else confirm();
              }}
            >
              {t("Confirm")}
            </Button>
          </>
        }
      >
        {confirmation === "delete" && (
          <Input
            label={t("Type DELETE to confirm")}
            value={confirmText}
            onChange={(event) => setConfirmText(event.target.value)}
          />
        )}
      </Modal>
    </div>
  );
}

function formatPreferenceDate(preferences) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: preferences.timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    })
      .formatToParts(new Date())
      .map(({ type, value }) => [type, value]),
  );
  return preferences.dateFormat
    .replace("YYYY", parts.year)
    .replace("MM", parts.month)
    .replace("DD", parts.day);
}

function PasswordSettings({ changePassword }) {
  const { t } = useLanguage();
  const [values, setValues] = useState({
    currentPassword: "",
    password: "",
    confirmPassword: "",
  });
  const [visibleFields, setVisibleFields] = useState({});
  const [message, setMessage] = useState(null);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState({});
  const strength = [
    values.password.length >= 8,
    /[a-z]/i.test(values.password),
    /\d/.test(values.password),
    /[^a-z\d]/i.test(values.password),
  ].filter(Boolean).length;
  async function submit(event) {
    event.preventDefault();
    const invalid = {
      currentPassword: values.currentPassword
        ? ""
        : "Enter your current password.",
      password: passwordError(values.password),
      confirmPassword:
        values.password === values.confirmPassword
          ? ""
          : "Passwords must match.",
    };
    setErrors(invalid);
    if (Object.values(invalid).some(Boolean)) return;
    setBusy(true);
    setMessage(null);
    try {
      const result = await changePassword(values);
      setMessage({ error: !result.ok, text: result.message });
      if (result.ok) {
        setValues({ currentPassword: "", password: "", confirmPassword: "" });
        setVisibleFields({});
      }
    } catch {
      setMessage({
        error: true,
        text: "Could not change the local password. Please retry.",
      });
    } finally {
      setBusy(false);
    }
  }
  return (
    <SettingsCard
      title="Change password"
      id="security-password"
      icon={LockKeyhole}
      className="settings-password-card"
    >
      <form onSubmit={submit} noValidate>
        <p className="profile-muted">
          {t(
            "Update your local demo password. This changes sign-in in this browser only.",
          )}
        </p>
        {Object.entries({
          currentPassword: "Current password",
          password: "New password",
          confirmPassword: "Confirm password",
        }).map(([key, label]) => (
          <div className="settings-password-field" key={key}>
            <Input
              label={t(label)}
              type={visibleFields[key] ? "text" : "password"}
              helperText={
                key === "password"
                  ? t(
                      "Use at least 8 characters, including a letter and a number.",
                    )
                  : undefined
              }
              autoComplete={
                key === "currentPassword" ? "current-password" : "new-password"
              }
              value={values[key]}
              required
              error={t(errors[key])}
              maxLength={128}
              disabled={busy}
              onChange={(event) =>
                setValues((previous) => ({
                  ...previous,
                  [key]: event.target.value,
                }))
              }
            />
            <button
              type="button"
              className="settings-password-reveal"
              disabled={busy}
              aria-label={t(
                visibleFields[key] ? "Hide {value0}" : "Show {value0}",
                { value0: t(label) },
              )}
              aria-pressed={Boolean(visibleFields[key])}
              onClick={() =>
                setVisibleFields((previous) => ({
                  ...previous,
                  [key]: !previous[key],
                }))
              }
            >
              {visibleFields[key] ? (
                <EyeOff size={18} aria-hidden="true" />
              ) : (
                <Eye size={18} aria-hidden="true" />
              )}
            </button>
          </div>
        ))}
        <label className="settings-strength">
          {t("Password strength")}
          <meter
            min="0"
            max="4"
            low="2"
            high="3"
            optimum="4"
            value={strength}
            aria-label={t("Password strength")}
          />
          {t(
            values.password
              ? ["Weak", "Weak", "Fair", "Good", "Strong"][strength]
              : "Not entered",
          )}
        </label>
        {message && (
          <p
            role={message.error ? "alert" : "status"}
            className={message.error ? "settings-error" : "settings-success"}
          >
            {t(message.text)}
          </p>
        )}
        <div className="settings-actions">
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => {
              setValues({
                currentPassword: "",
                password: "",
                confirmPassword: "",
              });
              setErrors({});
              setMessage(null);
              setVisibleFields({});
            }}
          >
            {t("Cancel")}
          </Button>
          <Button type="submit" loading={busy}>
            {t("Change password")}
          </Button>
        </div>
      </form>
    </SettingsCard>
  );
}
