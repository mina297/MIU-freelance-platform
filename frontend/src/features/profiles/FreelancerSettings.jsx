import {
  useContext,
  useEffect,
  useState,
  useRef,
  useSyncExternalStore,
} from "react";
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
  Info,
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
import SettingsEditButton from "./components/SettingsEditButton.jsx";
import ProfileCompletion from "./components/ProfileCompletion.jsx";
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
  saveAccountFields,
  saveAccountIdentity,
  accountIdentityKeys,
  accountContactKeys,
  settingsTabs,
  settingsSectionHeadings,
  validateSettingsSection,
  validateAccountFieldGroup,
} from "./freelancerSettingsModel.js";
import { passwordError } from "../auth/mockAuth.js";
import "./freelancerSettings.css";
import {
  isServerProfileId,
  fetchOwnServerProfile,
  getConfirmedProfile,
  serverProfileRevision,
} from "./utils/remoteStudentProfile.js";
import {
  settingsFromProfile,
  settingsData,
  saveRemoteSettings,
} from "./utils/serverSettings.js";
import { createOptimisticActions } from "./utils/optimisticActions.js";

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

function SettingsCard({
  title,
  children,
  className = "",
  icon: Icon,
  id,
  onEdit,
}) {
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
      {onEdit && <SettingsEditButton label={title} onClick={onEdit} />}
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
  const remote = isServerProfileId(profile.id);
  const cachedProfile = getConfirmedProfile(profile.id)?.profile;
  const profileRevision = useSyncExternalStore(
    serverProfileRevision.subscribe,
    serverProfileRevision.getSnapshot,
    serverProfileRevision.getSnapshot,
  );
  const [remoteBusy, setRemoteBusy] = useState(remote && !cachedProfile);
  const [initial] = useState(() => {
    try {
      return {
        data: remote
          ? cachedProfile
            ? settingsFromProfile(
                cachedProfile,
                auth.accountInformation?.email ?? "",
              )
            : defaultSettings()
          : loadSettings(profile.id),
        error: "",
      };
    } catch (error) {
      return { data: defaultSettings(), error: error.message };
    }
  });
  const [saved, setSaved] = useState(initial.data);
  const confirmedSettings = useRef(initial.data);
  const dirtyDraft = useRef(false);
  const [optimistic] = useState(createOptimisticActions);
  useEffect(() => () => optimistic.clear(), [optimistic]);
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
  const [contactEdit, setContactEdit] = useState(false);
  const [editing, setEditing] = useState({});
  useEffect(() => {
    if (!remote) return;
    let active = true;
    fetchOwnServerProfile().then((record) => {
      if (!active) return;
      setRemoteBusy(false);
      if (!record) {
        setLoadError(
          "Could not load your profile. Check your connection and retry.",
        );
        return;
      }
      const data = settingsFromProfile(
        record,
        auth.accountInformation?.email ?? "",
      );
      setSaved(data);
      confirmedSettings.current = data;
      if (!dirtyDraft.current) setDrafts(data);
    });
    return () => {
      active = false;
    };
  }, [remote, profile.id, auth.accountInformation?.email, profileRevision]);
  const current =
    settingsTabs.find((tab) => tab.id === section) ?? settingsTabs[0];
  const SectionIcon = sectionIcons[current.id];
  const SectionHeading = inApplicationShell ? "h1" : "h2";
  const notify = (id, text, error = false, retry) =>
    setMessages((previous) => ({ ...previous, [id]: { text, error, retry } }));
  async function reloadSavedSettings() {
    try {
      const record = remote ? await fetchOwnServerProfile() : null;
      if (remote && !record)
        throw new Error(
          "Could not load your profile. Check your connection and retry.",
        );
      const data = remote
        ? settingsFromProfile(record, auth.accountInformation?.email ?? "")
        : loadSettings(profile.id);
      setSaved(data);
      confirmedSettings.current = data;
      dirtyDraft.current = false;
      setDrafts(data);
      setLoadError("");
      setErrors({});
    } catch (error) {
      setLoadError(error.message);
    }
  }
  function update(id, key, value) {
    dirtyDraft.current = true;
    setDrafts((previous) => ({
      ...previous,
      [id]: { ...previous[id], [key]: value },
    }));
    setMessages((previous) => ({ ...previous, [id]: null }));
  }
  async function save(id, value = drafts[id]) {
    if (remoteBusy) return false;
    const nextErrors = validateSettingsSection(id, value);
    setErrors((previous) => ({ ...previous, [id]: nextErrors }));
    if (Object.keys(nextErrors).length) {
      notify(id, "Fix the highlighted fields before saving.", true);
      return false;
    }
    if (remote) {
      const previous = confirmedSettings.current[id];
      return (
        await optimistic.run(id, {
          apply: () => {
            setDrafts((state) => ({ ...state, [id]: value }));
            setSaved((state) => ({ ...state, [id]: value }));
            setEditing((state) => ({ ...state, [id]: false }));
            if (id === "preferences") {
              setLanguage(value.language, { persist: false });
              setAppearance?.(value.appearance, { persist: false });
            }
            notify(id, "Saving…");
          },
          request: () => saveRemoteSettings(id, value),
          confirmed: (result) => {
            if (id === "preferences") auth.syncPreferences?.(result);
            confirmedSettings.current = {
              ...confirmedSettings.current,
              [id]: result,
            };
          },
          commit: () => notify(id, "Profile saved to your account."),
          rollback: () => {
            const restored = confirmedSettings.current[id] ?? previous;
            setDrafts((state) => ({
              ...state,
              [id]: Object.fromEntries(
                Object.entries(state[id]).map(([key, current]) => [
                  key,
                  current === value[key] ? restored[key] : current,
                ]),
              ),
            }));
            setSaved((state) => ({ ...state, [id]: restored }));
            if (id === "preferences") {
              setLanguage(restored.language, { persist: false });
              setAppearance?.(restored.appearance, { persist: false });
            }
          },
          failed: (error) =>
            notify(
              id,
              error.message || "Could not save changes. Please retry.",
              true,
              () => void save(id, value),
            ),
        })
      ).ok;
    }
    try {
      const result = saveSettingsSection(auth.session, id, value);
      setSaved((previous) => ({ ...previous, [id]: result }));
      setDrafts((previous) => ({ ...previous, [id]: result }));
      if (id === "preferences") {
        setLanguage(value.language, { persist: false });
        setAppearance?.(value.appearance, { persist: false });
      }
      notify(id, "Changes saved locally in this browser.");
      setEditing((previous) => ({ ...previous, [id]: false }));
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
    setEditing((previous) => ({ ...previous, [id]: false }));
  }
  function accountValues(keys) {
    return Object.fromEntries(keys.map((key) => [key, drafts.account[key]]));
  }
  function validateAccountFields(keys) {
    const invalid = validateAccountFieldGroup(
      { ...saved.account, ...accountValues(keys) },
      keys,
    );
    setErrors((previous) => ({
      ...previous,
      account: {
        ...previous.account,
        ...Object.fromEntries(keys.map((key) => [key, invalid[key]])),
      },
    }));
    return invalid;
  }
  function resetAccountFields(keys) {
    setDrafts((previous) => ({
      ...previous,
      account: {
        ...previous.account,
        ...Object.fromEntries(keys.map((key) => [key, saved.account[key]])),
      },
    }));
    setErrors((previous) => ({
      ...previous,
      account: {
        ...previous.account,
        ...Object.fromEntries(keys.map((key) => [key, undefined])),
      },
    }));
  }
  function saveIdentity(patch) {
    if (remote) {
      confirmedSettings.current = {
        ...confirmedSettings.current,
        account: {
          ...confirmedSettings.current.account,
          ...accountValues(accountIdentityKeys),
        },
      };
      setSaved((previous) => ({
        ...previous,
        account: { ...previous.account, ...accountValues(accountIdentityKeys) },
      }));
      return;
    }
    const result = saveAccountIdentity(
      auth.session,
      patch,
      accountValues(accountIdentityKeys),
    );
    setSaved((previous) => ({ ...previous, account: result }));
  }
  async function saveContact(event) {
    event.preventDefault();
    if (remoteBusy) return;
    if (!contactEdit) return;
    if (Object.keys(validateAccountFields(accountContactKeys)).length) {
      notify(
        "account-contact",
        "Fix the highlighted fields before saving.",
        true,
      );
      return;
    }
    if (remote) {
      if (drafts.account.email !== (auth.accountInformation?.email ?? "")) {
        notify("account-contact", "Email changes are not available yet.", true);
        return;
      }
      const value = {
        ...confirmedSettings.current.account,
        ...accountValues(accountContactKeys),
      };
      const run = () =>
        optimistic.run("account-contact", {
          apply: () => {
            setSaved((state) => ({ ...state, account: value }));
            setContactEdit(false);
            notify("account-contact", "Saving…");
          },
          request: () => saveRemoteSettings("account", value),
          confirmed: (result) => {
            confirmedSettings.current = {
              ...confirmedSettings.current,
              account: result,
            };
          },
          commit: () =>
            notify("account-contact", "Profile saved to your account."),
          rollback: () => {
            setSaved((state) => ({
              ...state,
              account: confirmedSettings.current.account,
            }));
            setDrafts((state) => ({
              ...state,
              account: confirmedSettings.current.account,
            }));
          },
          failed: (error) =>
            notify(
              "account-contact",
              error.message || "Could not save changes. Please retry.",
              true,
              () => void run(),
            ),
        });
      await run();
      return;
    }
    try {
      const result = saveAccountFields(
        auth.session,
        accountValues(accountContactKeys),
      );
      setSaved((previous) => ({ ...previous, account: result }));
      setContactEdit(false);
      notify("account-contact", "Changes saved locally in this browser.");
    } catch (error) {
      notify(
        "account-contact",
        error.message || "Could not save changes. Please retry.",
        true,
      );
    }
  }
  function editContact() {
    if (!drafts.account.email) {
      update("account", "email", auth.accountInformation?.email ?? "");
    }
    setContactEdit(true);
    setMessages((previous) => ({ ...previous, "account-contact": null }));
    requestAnimationFrame(() =>
      document.getElementById("account-email")?.focus(),
    );
  }
  async function saveToggle(id, key, value) {
    if (remoteBusy) return;
    if (remote) {
      dirtyDraft.current = true;
      await optimistic.run(`${id}:${key}`, {
        apply: () => {
          setDrafts((state) => ({
            ...state,
            [id]: { ...state[id], [key]: value },
          }));
          notify(`${id}-toggle`, "Saving…");
        },
        request: () =>
          saveRemoteSettings(id, { [key]: value }, { patch: true }),
        confirmed: (result) => {
          confirmedSettings.current = {
            ...confirmedSettings.current,
            [id]: result,
          };
          setSaved((state) => ({ ...state, [id]: result }));
        },
        commit: () => {
          notify(`${id}-toggle`, "Profile saved to your account.");
          if (id === "privacy") onProfileSaved?.();
        },
        rollback: () =>
          setDrafts((state) => ({
            ...state,
            [id]: { ...state[id], [key]: confirmedSettings.current[id][key] },
          })),
        failed: (error) =>
          notify(
            `${id}-toggle`,
            error.message || "Could not save changes. Please retry.",
            true,
            () => void saveToggle(id, key, value),
          ),
      });
      return;
    }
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
      disabled={remoteBusy}
      onChange={(event) => update(id, key, event.target.value)}
      {...props}
    />
  );
  const choice = (id, key, label, options) => (
    <Select
      label={t(label)}
      value={drafts[id][key]}
      error={t(errors[id]?.[key])}
      disabled={remoteBusy}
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
        {messages[id].retry && (
          <Button variant="outline" onClick={messages[id].retry}>
            {t("Retry")}
          </Button>
        )}
      </p>
    );
  const actions = (id) => (
    <>
      {feedback(id)}
      {editing[id] && (
        <div className="settings-actions">
          <Button variant="outline" onClick={() => cancel(id)}>
            {t("Cancel")}
          </Button>
          <Button type="submit">{t("Save changes")}</Button>
        </div>
      )}
    </>
  );
  async function confirm() {
    if (confirmation === "sessions") {
      if (remote) {
        const result = await auth.revokeAllSessions();
        if (!result.ok) {
          notify(
            "security-toggle",
            result.errors?.form ??
              "Unable to complete the request. Try again later.",
            true,
          );
          return;
        }
      } else auth.logout();
      return;
    }
    if (["delete", "deactivate"].includes(confirmation)) {
      if (!(await save("management", { request: confirmation }))) return;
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
    if (remote) {
      notify(
        "management",
        "These profile settings are not available yet.",
        true,
      );
      return;
    }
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
  function completeProfileField(field) {
    onSectionChange?.(field.section);
    if (field.target === "account-phone") editContact();
    else if (field.target === "profile-photo")
      document.querySelector(".account-photo-picker__camera")?.click();
    else {
      const control = document.getElementById(field.target);
      control?.closest("form")?.querySelector(".settings-edit-button")?.click();
    }
    requestAnimationFrame(() => {
      const target =
        field.target === "profile-photo"
          ? document.querySelector(".account-photo-picker__camera")
          : document.getElementById(field.target);
      target?.scrollIntoView({ block: "center" });
      target?.focus({ preventScroll: true });
    });
  }
  return (
    <div
      className="freelancer-settings"
      data-settings-view={current.id}
      aria-busy={remoteBusy}
    >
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
            <div className="settings-account">
              <ProfileCompletion
                profile={profile}
                account={saved.account}
                onSelectField={completeProfileField}
              />
              <div
                role="region"
                id="profile-panel-identity"
                aria-label={t("Profile & Identity")}
                className="settings-account-identity"
              >
                <ProfileEditPage
                  embedded
                  section="account"
                  profileId={profile.id}
                  role="student"
                  onSaved={onProfileSaved}
                  onCancel={() => resetAccountFields(accountIdentityKeys)}
                  validateAdditionalFields={() =>
                    validateAccountFields(accountIdentityKeys)
                  }
                  saveOverride={saveIdentity}
                  serverDataPatch={(data) =>
                    settingsData(data, "account", {
                      ...saved.account,
                      ...accountValues(accountIdentityKeys),
                    })
                  }
                  accountEmail={auth.accountInformation?.email ?? ""}
                  additionalFields={
                    <>
                      {field(id, "username", "Username", {
                        id: "account-username",
                        autoComplete: "username",
                      })}
                      {field(id, "country", "Country", {
                        id: "account-country",
                        required: true,
                        autoComplete: "country-name",
                      })}
                      {field(id, "city", "City", {
                        id: "account-city",
                        autoComplete: "address-level2",
                      })}
                      {field(id, "dateOfBirth", "Date of birth (optional)", {
                        id: "account-date-of-birth",
                        type: "date",
                        min: "1900-01-01",
                        max: new Date().toISOString().slice(0, 10),
                      })}
                    </>
                  }
                />
              </div>
              <div
                id="profile-panel-contact"
                className="settings-account-contact"
              >
                <SettingsCard
                  title="Contact and personal details"
                  id="account-contact"
                >
                  {!contactEdit && (
                    <SettingsEditButton
                      className="settings-contact-edit"
                      label="Contact and personal details"
                      onClick={editContact}
                    />
                  )}
                  <form noValidate onSubmit={saveContact}>
                    <div className="settings-grid settings-contact-fields">
                      <div>
                        {field(id, "email", "Email Address", {
                          id: "account-email",
                          type: "email",
                          value: contactEdit
                            ? drafts.account.email
                            : saved.account.email ||
                              auth.accountInformation?.email ||
                              "",
                          readOnly: !contactEdit,
                          autoComplete: "email",
                          helperText: t(
                            "No verification email is sent in this demo.",
                          ),
                        })}
                      </div>
                      <div>
                        {field(id, "phone", "Phone number", {
                          id: "account-phone",
                          type: "tel",
                          readOnly: !contactEdit,
                          autoComplete: "tel",
                        })}
                        <p className="settings-account-contact-note">
                          <Info size={16} aria-hidden="true" />
                          {t("Changes update local request preferences only.")}
                        </p>
                      </div>
                    </div>
                    {feedback("account-contact")}
                    {contactEdit && (
                      <div className="settings-actions">
                        <Button
                          variant="outline"
                          onClick={() => {
                            resetAccountFields(accountContactKeys);
                            setContactEdit(false);
                            notify(
                              "account-contact",
                              "Unsaved changes discarded.",
                            );
                          }}
                        >
                          {t("Cancel")}
                        </Button>
                        <Button type="submit">{t("Save changes")}</Button>
                      </div>
                    )}
                  </form>
                </SettingsCard>
              </div>
            </div>
          )}
          {id === "professional" && (
            <div className="settings-stack">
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
                <PasswordSettings
                  changePassword={auth.changeOwnPassword}
                  remote={remote}
                />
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
                <div className="settings-session-row">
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
                </div>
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
                onEdit={
                  !editing.payments
                    ? () =>
                        setEditing((previous) => ({
                          ...previous,
                          payments: true,
                        }))
                    : undefined
                }
              >
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    save(id);
                  }}
                >
                  <fieldset
                    className="settings-edit-fields"
                    disabled={!editing.payments}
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
                  </fieldset>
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
                onEdit={
                  !editing.preferences
                    ? () =>
                        setEditing((previous) => ({
                          ...previous,
                          preferences: true,
                        }))
                    : undefined
                }
              >
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    save(id);
                  }}
                >
                  <fieldset
                    className="settings-edit-fields"
                    disabled={!editing.preferences}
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
                  </fieldset>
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

function PasswordSettings({ changePassword, remote = false }) {
  const [editing, setEditing] = useState(false);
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
    if (!editing) return;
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
      setMessage({
        error: !result.ok,
        text:
          result.message ||
          (result.ok
            ? "Password changed. Sign in again."
            : Object.values(result.errors ?? {}).join(" ")),
      });
      if (result.ok) {
        setEditing(false);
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
      onEdit={!editing ? () => setEditing(true) : undefined}
    >
      <form onSubmit={submit} noValidate>
        <p className="profile-muted">
          {t(
            remote
              ? "Changing your password signs out all sessions."
              : "Update your local demo password. This changes sign-in in this browser only.",
          )}
        </p>
        <fieldset
          className="settings-edit-fields settings-password-fields"
          disabled={!editing || busy}
        >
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
                  key === "currentPassword"
                    ? "current-password"
                    : "new-password"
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
        </fieldset>
        {message && (
          <p
            role={message.error ? "alert" : "status"}
            className={message.error ? "settings-error" : "settings-success"}
          >
            {t(message.text)}
          </p>
        )}
        <div className="settings-password-footer">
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
          {editing && (
            <div className="settings-actions">
              <Button
                variant="outline"
                disabled={busy}
                onClick={() => {
                  setEditing(false);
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
                {t("Update password")}
              </Button>
            </div>
          )}
        </div>
      </form>
    </SettingsCard>
  );
}
