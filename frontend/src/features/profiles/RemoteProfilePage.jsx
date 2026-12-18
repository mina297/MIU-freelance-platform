import { useContext, useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useLanguage } from "../../i18n/LanguageContext.js";
import { useAuth } from "../../hooks/useAuth.js";
import { securityRequest } from "../auth/securityApi.js";
import AuthForm from "../auth/AuthForm.jsx";
import { ApplicationShellContext } from "../../components/navigation/NavigationContext.js";
import "./studentProfile.css";
import { useProfileRobots } from "./hooks/useProfileRobots.js";

const textFields = [
  ["headline", "Headline", 120],
  ["location", "Location", 120],
  ["shortBio", "Short bio", 500],
  ["about", "About", 5000],
  ["organizationName", "Organization name", 150],
  ["fieldOfStudy", "Field of study", 150],
  ["yearLabel", "Year", 80],
  ["availability", "Availability", 100],
];
export function ProfileEditor({ profile, onSaved }) {
  const { t } = useLanguage();
  const [data, setData] = useState(profile.data);
  const [isPublic, setPublic] = useState(profile.isPublic);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [lists, setLists] = useState({
    skills: (data.skills ?? []).join(", "),
    languages: (data.languages ?? []).join(", "),
    links: (data.links ?? []).join("\n"),
  });
  async function save(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    const payload = {
      ...data,
      skills: lists.skills
        .split(",")
        .map((v) => v.trim())
        .filter(Boolean),
      languages: lists.languages
        .split(",")
        .map((v) => v.trim())
        .filter(Boolean),
      links: lists.links
        .split("\n")
        .map((v) => v.trim())
        .filter(Boolean),
    };
    const result = await securityRequest("/users/me/profile", {
      data: payload,
      isPublic,
      version: profile.version,
    });
    setBusy(false);
    if (result.ok) onSaved();
    else
      setError(
        Object.values(result.errors ?? {}).join(" ") ||
          "Unable to complete the request. Try again later.",
      );
  }
  return (
    <form onSubmit={save} className="auth-fields" aria-busy={busy}>
      <h2>{t("Edit profile")}</h2>
      <p>
        {t(
          "Your profile is saved on the server. Only published profiles are visible to visitors.",
        )}
      </p>
      <fieldset disabled={busy} className="grid gap-4 sm:grid-cols-2">
        {textFields
          .filter(([key]) =>
            profile.role === "STUDENT"
              ? key !== "organizationName"
              : !["fieldOfStudy", "yearLabel", "availability"].includes(key),
          )
          .map(([key, label, max]) => (
            <label key={key} className="grid gap-2">
              {t(label)}
              {key === "about" ? (
                <textarea
                  className="auth-input"
                  maxLength={max}
                  value={data[key] ?? ""}
                  onChange={(e) => setData({ ...data, [key]: e.target.value })}
                />
              ) : (
                <input
                  className="auth-input"
                  maxLength={max}
                  value={data[key] ?? ""}
                  onChange={(e) => setData({ ...data, [key]: e.target.value })}
                />
              )}
            </label>
          ))}
        {["skills", "languages", "links"].map((key) => (
          <label key={key} className="grid gap-2">
            {t(
              key === "links"
                ? "HTTPS links, one per line"
                : key === "skills"
                  ? "Skills, separated by commas"
                  : "Languages, separated by commas",
            )}
            <textarea
              className="auth-input"
              maxLength={2600}
              value={lists[key]}
              onChange={(e) => setLists({ ...lists, [key]: e.target.value })}
            />
          </label>
        ))}
        {profile.role === "STUDENT" && (
          <label className="grid gap-2">
            {t("Hourly rate (EGP)")}
            <input
              className="auth-input"
              type="number"
              min="0"
              max="1000000"
              step="0.01"
              value={data.rateEGP ?? ""}
              onChange={(e) =>
                setData({
                  ...data,
                  rateEGP:
                    e.target.value === "" ? null : Number(e.target.value),
                })
              }
            />
          </label>
        )}
        <label className="flex gap-2 items-center">
          <input
            type="checkbox"
            checked={isPublic}
            onChange={(e) => setPublic(e.target.checked)}
          />
          {t("Publish my profile")}
        </label>
      </fieldset>
      {error && <p role="alert">{t(error)}</p>}
      <button className="auth-submit" disabled={busy}>
        {t(busy ? "Please wait…" : "Save changes")}
      </button>
      <Link to="/profile">{t("Cancel")}</Link>
    </form>
  );
}
export function SecuritySettings() {
  const { t } = useLanguage();
  const auth = useAuth();
  const navigate = useNavigate();
  const [sessions, setSessions] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <section className="grid gap-5">
      <AuthForm
        title={t("Change password")}
        submitLabel={t("Change password")}
        notice="Changing your password signs out all sessions."
        fields={[
          {
            name: "currentPassword",
            label: "Current password",
            type: "password",
            autoComplete: "current-password",
            maxLength: 128,
            revealPassword: true,
          },
          {
            name: "password",
            label: "New password",
            type: "password",
            autoComplete: "new-password",
            maxLength: 128,
            revealPassword: true,
          },
          {
            name: "confirmPassword",
            label: "Confirm password",
            type: "password",
            autoComplete: "new-password",
            maxLength: 128,
            revealPassword: true,
          },
        ]}
        onSubmit={async (values) => {
          const result = await auth.changeOwnPassword({
            currentPassword: values.currentPassword,
            password: values.password,
            confirmPassword: values.confirmPassword,
          });
          if (result.ok) navigate("/login", { replace: true });
          return result;
        }}
      />
      <h2>{t("Active sessions")}</h2>
      <button
        type="button"
        disabled={busy}
        className="profile-action"
        onClick={async () => {
          setBusy(true);
          const result = await auth.listSessions();
          setBusy(false);
          if (result.ok) {
            setSessions(result.sessions);
            setError("");
          } else setError(result.errors?.form);
        }}
      >
        {t("Check active sessions")}
      </button>
      {sessions && (
        <p role="status">
          {t("Active sessions")}: {sessions.length}
        </p>
      )}
      {error && <p role="alert">{t(error)}</p>}
      <button
        type="button"
        disabled={busy}
        className="profile-action"
        onClick={async () => {
          setBusy(true);
          const result = await auth.revokeAllSessions();
          setBusy(false);
          if (result.ok) navigate("/login", { replace: true });
          else setError(result.errors?.form);
        }}
      >
        {t("Sign out all sessions")}
      </button>
    </section>
  );
}
export default function RemoteProfilePage({
  own = false,
  profileId,
  expectedRole,
  editing = false,
}) {
  useProfileRobots(false);
  const Content = useContext(ApplicationShellContext) ? "main" : "div";
  const { t } = useLanguage();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [result, setResult] = useState(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let cancelled = false;
    securityRequest(
      own ? "/users/me/profile" : `/profiles/${encodeURIComponent(profileId)}`,
    ).then((value) => {
      if (!cancelled) setResult(value);
    });
    return () => {
      cancelled = true;
    };
  }, [own, profileId, attempt]);
  const profile = result?.profile;
  return (
    <Content className="student-profile-page">
      <div className="student-profile-shell grid gap-6">
        {!result ? (
          <h1 role="status">{t("Loading profile…")}</h1>
        ) : !result.ok ||
          !profile ||
          (expectedRole && profile.role !== expectedRole) ? (
          <section>
            <h1>{t("Profile unavailable")}</h1>
            <p role="alert">
              {t(
                result.errors?.form ??
                  "This profile is private or unavailable.",
              )}
            </p>
            <button
              type="button"
              className="profile-action"
              onClick={() => {
                setResult(null);
                setAttempt((v) => v + 1);
              }}
            >
              {t("Retry")}
            </button>
          </section>
        ) : (
          <>
            <header className="profile-hero">
              <div className="profile-hero__identity">
                <h1>{profile.displayName}</h1>
                <p>{profile.data.headline}</p>
                {profile.verified && <p>{t("Verified profile")}</p>}
              </div>
              {own && (
                <nav className="profile-hero__actions">
                  <Link className="profile-action" to="/profile/edit">
                    {t("Edit profile")}
                  </Link>
                  <Link
                    className="profile-action"
                    to="/profile?settings=security"
                  >
                    {t("Account security")}
                  </Link>
                  <Link className="profile-action" to="/profile">
                    {t("Profile")}
                  </Link>
                </nav>
              )}
            </header>
            {own &&
            (editing ||
              ["account", "professional", "privacy"].includes(
                params.get("settings"),
              )) ? (
              <ProfileEditor
                key={profile.id}
                profile={profile}
                onSaved={() => navigate("/profile")}
              />
            ) : own && params.get("settings") === "security" ? (
              <SecuritySettings />
            ) : own && params.has("settings") ? (
              <p role="status">
                {t("These profile settings are not available yet.")}
              </p>
            ) : (
              <section className="grid gap-4">
                <h2>{t("About")}</h2>
                <p className="whitespace-pre-wrap break-words">
                  {profile.data.about ||
                    profile.data.shortBio ||
                    t("No profile details yet.")}
                </p>
                {textFields
                  .filter(
                    ([key]) =>
                      !["about", "headline", "shortBio"].includes(key) &&
                      profile.data[key],
                  )
                  .map(([key, label]) => (
                    <p key={key}>
                      <strong>{t(label)}: </strong>
                      {profile.data[key]}
                    </p>
                  ))}
                {profile.data.skills?.length > 0 && (
                  <p>
                    {t("Skills")}: {profile.data.skills.join(", ")}
                  </p>
                )}
                {profile.data.languages?.length > 0 && (
                  <p>
                    {t("Languages")}: {profile.data.languages.join(", ")}
                  </p>
                )}
                {profile.data.rateEGP != null && (
                  <p>
                    {t("Hourly rate (EGP)")}: {profile.data.rateEGP}
                  </p>
                )}
                {profile.data.links?.map((link) => (
                  <a
                    className="break-all underline"
                    key={link}
                    href={link}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {link}
                  </a>
                ))}
                {own && (
                  <p>
                    {t(
                      profile.isPublic
                        ? "Your profile is published."
                        : "Your profile is private.",
                    )}
                  </p>
                )}
              </section>
            )}
          </>
        )}
      </div>
    </Content>
  );
}
