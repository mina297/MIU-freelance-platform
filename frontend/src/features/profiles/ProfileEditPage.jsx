import { useLanguage } from "../../i18n/LanguageContext.js";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useAuth } from "../../hooks/useAuth.js";
import { ownsProfile } from "./utils/profileOwnership.js";
import {
  clientProfiles,
  studentProfiles,
} from "../../data/fixtures/profiles.js";
import {
  DEFAULT_CLIENT_PROFILE_ID,
  DEFAULT_STUDENT_PROFILE_ID,
} from "./constants.js";
import FileUploadField from "./components/FileUploadField.jsx";
import SettingsEditButton from "./components/SettingsEditButton.jsx";
import { getProfileEdit, saveProfileEdit } from "./utils/profileEditStorage.js";
import { resolveExternalLink } from "./utils/safeExternalUrl.js";
import { getRegistrationProfile } from "./registrationProfiles.js";
import {
  fetchProfileResult,
  getCachedProfile,
  isServerProfileId,
  saveServerProfile,
  toServerData,
  toViewProfile,
  serverProfileRevision,
} from "./utils/remoteStudentProfile.js";
import { getProfileSetupDraft } from "./profileSetupDraft.js";
import { getProfileWorkCategory } from "./profileWorkCategories.js";
import { saveProfilePhoto } from "./utils/remotePortfolio.js";
import { saveNotices } from "./utils/saveNotices.js";
import { useProfileRobots } from "./hooks/useProfileRobots.js";

export default function ProfileEditPage(props) {
  useProfileRobots(false, !props.embedded);
  const { t } = useLanguage();

  const { session } = useAuth();
  const role = props.role ?? session.user?.role;
  const profileId = props.profileId ?? session.user?.id;
  if (!ownsProfile(session, profileId, role))
    return (
      <p role="alert">
        {t("Only the active profile owner can edit this profile.")}
      </p>
    );
  if (isServerProfileId(profileId))
    return (
      <ServerProfileEditor
        {...props}
        profileId={profileId}
        role={role}
        session={session}
      />
    );
  return (
    <ProfileEditor
      {...props}
      key={`${profileId}:${role}`}
      profileId={profileId}
      role={role}
      session={session}
    />
  );
}

/** Loads the signed-in account's profile from the backend before editing. */
function ServerProfileEditor(props) {
  const { t } = useLanguage();
  const [state, setState] = useState(() => {
    const cached = getCachedProfile(props.profileId, true);
    return cached
      ? { status: "ready", profile: cached.profile }
      : { status: "loading", profile: null };
  });
  const [attempt, setAttempt] = useState(0);
  const revision = useSyncExternalStore(
    serverProfileRevision.subscribe,
    serverProfileRevision.getSnapshot,
    serverProfileRevision.getSnapshot,
  );
  useEffect(() => {
    let cancelled = false;
    fetchProfileResult(props.profileId, true, { force: attempt > 0 }).then(
      (result) => {
        if (!cancelled && !result.cancelled)
          setState((previous) =>
            result.ok
              ? { status: "ready", profile: result.profile }
              : previous.profile && ![401, 403, 404].includes(result.status)
                ? { ...previous, refreshError: true }
                : { status: "error", profile: null },
          );
      },
    );
    return () => {
      cancelled = true;
    };
  }, [props.profileId, attempt, revision]);
  if (state.status === "loading")
    return <p role="status">{t("Loading profile…")}</p>;
  if (state.status === "error")
    return (
      <section>
        <p role="alert">{t("Could not load your profile. Try again later.")}</p>
        <button
          type="button"
          onClick={() => {
            setState({ status: "loading", profile: null });
            setAttempt((n) => n + 1);
          }}
        >
          {t("Retry")}
        </button>
      </section>
    );
  return (
    <>
      {state.refreshError && (
        <p role="alert" className="settings-error">
          {t("Could not refresh your profile. Showing previously loaded data.")}{" "}
          <button
            type="button"
            className="profile-text-action"
            onClick={() => setAttempt((value) => value + 1)}
          >
            {t("Retry")}
          </button>
        </p>
      )}
      <ProfileEditor
        {...props}
        key={`${props.profileId}:${props.role}`}
        serverProfile={state.profile}
      />
    </>
  );
}

function buildLinkRecord(id, type, label, raw) {
  const resolved = resolveExternalLink(raw);
  return {
    id,
    type,
    label,
    urlDisplay: resolved.display || String(raw).trim(),
    href: resolved.href || resolved.display,
  };
}

const SKILL_SUGGESTIONS = [
  "Branding",
  "Figma",
  "Illustration",
  "React",
  "JavaScript",
  "Tailwind CSS",
  "Node.js",
  "UI Design",
];

/**
 * @param {object} profile
 */
function buildInitialForm(profile) {
  return {
    displayName: profile.displayName ?? "",
    firstName: (profile.displayName ?? "").split(" ")[0],
    lastName: (profile.displayName ?? "").split(" ").slice(1).join(" "),
    experience: profile.experience ?? "",
    fieldOfStudy: profile.fieldOfStudy ?? "",
    yearLabel: profile.yearLabel ?? "",
    headline: profile.headline ?? "",
    shortBio: profile.shortBio ?? "",
    aboutText: (profile.aboutParagraphs ?? []).join("\n\n"),
    skillsText: (profile.skills ?? []).join(", "),
    availability: profile.availability ?? "",
    location: profile.location ?? "",
    languagesText: (profile.languages ?? []).join(", "),
    rateEGP:
      profile.rateEGP === null || profile.rateEGP === undefined
        ? ""
        : String(profile.rateEGP),
    organizationName: profile.organizationName ?? "",
    github: profile.links?.find((l) => l.type === "github")?.urlDisplay ?? "",
    linkedin:
      profile.links?.find((l) => l.type === "linkedin")?.urlDisplay ?? "",
    portfolio:
      profile.links?.find((l) => l.type === "portfolio" || l.type === "website")
        ?.urlDisplay ?? "",
    profileImage: profile.profileImage || "",
  };
}

/**
 * @param {ReturnType<typeof buildInitialForm>} form
 * @param {'student' | 'client'} role
 */
function validateEditForm(form, role, section) {
  /** @type {Record<string, string>} */
  const errors = {};
  if (section === "account") {
    if (!form.firstName.trim()) errors.firstName = "Enter your first name.";
    if (!form.lastName.trim()) errors.lastName = "Enter your last name.";
    return errors;
  }
  if (!form.displayName.trim())
    errors.displayName = "Display name is required.";
  if (!form.shortBio.trim() || form.shortBio.trim().length < 20) {
    errors.shortBio = "Write a short bio of at least 20 characters.";
  }
  if (role === "student") {
    if (!form.skillsText.trim()) errors.skillsText = "Add at least one skill.";
    if (!form.availability.trim()) {
      errors.availability = "Availability is required for student profiles.";
    }
    if (
      form.rateEGP !== "" &&
      (!/^\d+(\.\d{1,2})?$/.test(form.rateEGP) ||
        Number(form.rateEGP) <= 0 ||
        Number(form.rateEGP) > Number.MAX_SAFE_INTEGER / 100)
    ) {
      errors.rateEGP = "Rate must be a number in EGP.";
    }
  }
  if (role === "client" && !form.organizationName.trim()) {
    errors.organizationName = "Organization name is required.";
  }
  return errors;
}

/**
 * Edit Profile page with local demo persistence.
 * Expected route: `/profile/edit`
 *
 * Does not modify AuthProvider — profile id/role are passed as props
 * (or chosen in the Member 5 preview shell).
 *
 * @param {{
 *   profileId?: string,
 *   role?: 'student' | 'client',
 *   onCancel?: () => void,
 *   onSaved?: (profileId: string) => void,
 * }} props
 */
function ProfileEditor({
  profileId,
  role = "student",
  onCancel,
  onSaved,
  session,
  section,
  embedded = false,
  additionalFields,
  validateAdditionalFields,
  saveOverride,
  accountEmail,
  serverProfile,
  serverDataPatch,
}) {
  const { t } = useLanguage();
  const { refreshSession } = useAuth();

  const resolvedId =
    profileId ||
    (role === "client"
      ? DEFAULT_CLIENT_PROFILE_ID
      : DEFAULT_STUDENT_PROFILE_ID);

  const baseProfile = useMemo(() => {
    if (serverProfile) return toViewProfile(serverProfile);
    const list = role === "client" ? clientProfiles : studentProfiles;
    return (
      list.find((p) => p.id === resolvedId) ??
      getRegistrationProfile(resolvedId, role)
    );
  }, [role, resolvedId, serverProfile]);

  const initial = useMemo(() => {
    if (!baseProfile) return null;
    const overrides = serverProfile ? null : getProfileEdit(resolvedId);
    const profile = { ...baseProfile, ...(overrides ?? {}) };
    const workCategory =
      role === "student"
        ? getProfileWorkCategory(getProfileSetupDraft(session)?.categoryId)
        : null;
    return buildInitialForm({
      ...profile,
      headline:
        overrides?.headline ??
        (baseProfile.headline || workCategory?.label || ""),
    });
  }, [baseProfile, resolvedId, role, session, serverProfile]);

  const [form, setForm] = useState(initial);
  const [savedForm, setSavedForm] = useState(initial);
  const [photoPreview, setPhotoPreview] = useState(initial?.profileImage || "");
  const [photoChange, setPhotoChange] = useState(null);
  const [errors, setErrors] = useState({});
  const [status, setStatus] = useState("idle");
  const [editing, setEditing] = useState(!embedded);
  const [message, setMessage] = useState("");
  const [savedServerMeta, setServerMeta] = useState(
    serverProfile
      ? {
          version: serverProfile.version,
          isPublic: serverProfile.isPublic,
          data: serverProfile.data ?? {},
        }
      : null,
  );
  const serverMeta =
    serverProfile &&
    (!savedServerMeta || serverProfile.version > savedServerMeta.version)
      ? {
          version: serverProfile.version,
          isPublic: serverProfile.isPublic,
          data: serverProfile.data ?? {},
        }
      : savedServerMeta;

  if (!baseProfile || !form) {
    return (
      <div className="w-full bg-surface-page px-5 py-8 md:px-[120px]">
        <div
          className="rounded-panel border border-border-soft bg-[var(--theme-surface,#fff)] p-8 text-center"
          role="alert"
        >
          <h1 className="text-xl font-semibold text-miu-black">
            {t("Profile not found")}
          </h1>
          <p className="mt-2 text-sm text-ink-secondary">
            {t("Cannot edit")} <span className="font-medium">{resolvedId}</span>
            .
          </p>
        </div>
      </div>
    );
  }

  function updateField(key, value) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  function handleCancel() {
    if (embedded) setEditing(false);
    setForm(savedForm);
    setPhotoPreview(savedForm.profileImage || "");
    setPhotoChange(null);
    setErrors({});
    setStatus("idle");
    setMessage("");
    onCancel?.();
  }

  async function handleSubmit(event, { background = false } = {}) {
    event?.preventDefault?.();
    if (!background && (!editing || status === "saving")) return;
    const nextErrors = {
      ...validateEditForm(form, role, section),
      ...validateAdditionalFields?.(),
    };
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      setStatus("error");
      setMessage("Fix the highlighted fields before saving.");
      return;
    }

    setStatus("saving");
    setMessage(serverProfile ? "Saving…" : "");
    if (serverProfile && embedded) setEditing(false);
    // The standalone editor leaves right away; a failure is reported by a toast.
    const detached = Boolean(serverProfile && !embedded);
    if (detached && !background) onSaved?.(resolvedId);
    try {
      async function persist(patch, identity) {
        const result = await saveServerProfile({
          version: serverMeta.version,
          isPublic: serverMeta.isPublic,
          data: toServerData(
            serverDataPatch
              ? serverDataPatch(serverMeta.data)
              : serverMeta.data,
            patch,
          ),
          identity,
          optimistic: true,
        });
        if (!result.ok)
          throw new Error(
            Object.values(result.errors ?? {}).join(" ") ||
              "Could not save profile changes. Try again later.",
          );
        const fresh = result.profile;
        setServerMeta({
          version: fresh.version,
          isPublic: fresh.isPublic,
          data: fresh.data,
        });
        if (identity) void refreshSession?.();
        if (photoChange) {
          const uploaded = await saveProfilePhoto(photoChange.file);
          if (!uploaded.ok)
            throw new Error(
              "Could not save profile photo. Your other changes were saved. Retry the photo.",
            );
          setPhotoChange(null);
          serverProfileRevision.bump();
        }
      }
      const skills = form.skillsText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const languages = form.languagesText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const aboutParagraphs = form.aboutText
        .split(/\n\s*\n/)
        .map((p) => p.trim())
        .filter(Boolean);

      const links = [];
      if (form.github.trim()) {
        links.push(
          buildLinkRecord(
            `link_${resolvedId}_github`,
            "github",
            "GitHub",
            form.github,
          ),
        );
      }
      if (form.linkedin.trim()) {
        links.push(
          buildLinkRecord(
            `link_${resolvedId}_linkedin`,
            "linkedin",
            "LinkedIn",
            form.linkedin,
          ),
        );
      }
      if (form.portfolio.trim()) {
        links.push(
          buildLinkRecord(
            `link_${resolvedId}_portfolio`,
            role === "client" ? "website" : "portfolio",
            role === "client" ? "Website" : "Portfolio",
            form.portfolio,
          ),
        );
      }

      /** @type {Record<string, unknown>} */
      const patch = {
        displayName: form.displayName.trim(),
        headline: form.headline.trim(),
        shortBio: form.shortBio.trim(),
        aboutParagraphs,
        location: form.location.trim(),
        links,
        profileImage:
          form.profileImage || photoPreview || baseProfile.profileImage,
        profileImageAlt: `Profile photo of ${form.displayName.trim()}`,
      };

      if (role === "student") {
        patch.firstName =
          form.displayName.trim().split(" ")[0] || form.displayName.trim();
        patch.skills = skills.length ? skills : baseProfile.skills;
        patch.availability = form.availability.trim();
        patch.languages = languages;
        patch.rateEGP = form.rateEGP === "" ? null : Number(form.rateEGP);
      } else {
        patch.organizationName = form.organizationName.trim();
      }

      if (section === "account") {
        const displayName = `${form.firstName.trim()} ${form.lastName.trim()}`;
        const accountPatch = {
          displayName,
          firstName: form.firstName.trim(),
          location: form.location.trim(),
          profileImage: photoPreview,
          profileImageAlt: `Profile photo of ${displayName}`,
        };
        if (serverProfile) {
          await persist(accountPatch, {
            firstName: form.firstName.trim(),
            lastName: form.lastName.trim(),
          });
          saveOverride?.(accountPatch);
        } else if (saveOverride) saveOverride(accountPatch);
        else if (!serverProfile)
          saveProfileEdit(resolvedId, accountPatch, session);
      } else {
        if (role === "student") {
          patch.experience = form.experience.trim();
          patch.fieldOfStudy = form.fieldOfStudy.trim();
          patch.yearLabel = form.yearLabel.trim();
        }
        // An embedded professional editor must not overwrite newer account edits.
        if (section === "professional") {
          for (const key of [
            "displayName",
            "firstName",
            "location",
            "profileImage",
            "profileImageAlt",
          ])
            delete patch[key];
        }
        if (serverProfile) {
          await persist(
            patch,
            section === "professional"
              ? undefined
              : {
                  firstName: form.displayName.trim().split(/\s+/)[0],
                  lastName: form.displayName
                    .trim()
                    .split(/\s+/)
                    .slice(1)
                    .join(" "),
                },
          );
        } else saveProfileEdit(resolvedId, patch, session);
      }
      setSavedForm({ ...form, profileImage: photoPreview });
      setStatus("success");
      if (embedded) setEditing(false);
      setMessage(
        serverProfile
          ? "Profile saved to your account."
          : "Profile saved locally in this browser until site data is cleared.",
      );
      if (!detached) onSaved?.(resolvedId);
      else saveNotices.clear();
    } catch (error) {
      setStatus("error");
      if (detached) {
        saveNotices.fail(
          error.message || "Could not save profile changes. Try again later.",
          () => void handleSubmit(null, { background: true }),
        );
        return;
      }
      if (serverProfile) {
        if (embedded) setEditing(true);
        setMessage(
          error.message || "Could not save profile changes. Try again later.",
        );
        return;
      }
      setMessage(
        "Could not save profile changes. Browser storage may be full or unavailable. Your changes are still here; try a smaller image or retry.",
      );
    }
  }

  const formActions = (
    <div
      className={
        embedded && section === "account"
          ? "settings-account-header-actions"
          : "flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end"
      }
    >
      <button
        type="button"
        onClick={handleCancel}
        className="h-11 rounded-full border border-border-soft px-5 text-sm font-semibold text-miu-black"
        disabled={status === "saving"}
      >
        {t("Cancel")}
      </button>
      <button
        type="submit"
        className="h-11 rounded-full bg-miu-red px-5 text-sm font-semibold text-white hover:bg-miu-red-dark disabled:opacity-60"
        disabled={status === "saving"}
      >
        {status === "saving" ? t("Saving…") : t("Save changes")}
      </button>
    </div>
  );

  return (
    <div
      className={
        embedded ? "settings-profile-editor" : "w-full bg-surface-page"
      }
    >
      <div
        className={
          embedded
            ? ""
            : "mx-auto flex w-full max-w-[800px] flex-col gap-6 px-5 py-8 sm:px-8 md:px-[120px] md:py-12"
        }
      >
        {!embedded && (
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-[var(--theme-accent,var(--color-miu-red))]">
              {t(
                serverProfile
                  ? "Your profile is saved on the server."
                  : "Simulated Phase 1 workflow",
              )}
            </p>
            <h1 className="mt-1 text-2xl font-bold text-miu-black">
              {t("Edit profile")}
            </h1>
            <p className="mt-1 text-sm text-ink-secondary">
              {t("Update your details, skills and links.")}
            </p>
          </div>
        )}

        <form
          className="space-y-5 rounded-panel border border-border-soft bg-[var(--theme-surface,#fff)] p-5 shadow-[var(--shadow-panel)] sm:p-6"
          onSubmit={handleSubmit}
          noValidate
        >
          {embedded && section !== "account" && !editing && (
            <SettingsEditButton
              label="Professional Profile"
              onClick={() => {
                if (status !== "saving") setEditing(true);
              }}
            />
          )}
          {section !== "professional" && (
            <FileUploadField
              label={t("Profile photo")}
              compact={embedded && section === "account"}
              summary={
                embedded && section === "account" ? (
                  <>
                    <strong className="account-photo-picker__name">
                      {[form.firstName, form.lastName]
                        .filter(Boolean)
                        .join(" ") || t("Profile photo")}
                    </strong>
                    <div className="account-photo-picker__details">
                      <span>{accountEmail}</span>
                      <span className="settings-account-demo">
                        {t(serverProfile ? "Saved account" : "Demo Mode")}
                      </span>
                    </div>
                  </>
                ) : undefined
              }
              actions={
                editing ? (
                  formActions
                ) : (
                  <SettingsEditButton
                    label="Account Information"
                    onClick={() => {
                      if (status !== "saving") setEditing(true);
                    }}
                  />
                )
              }
              disabled={status === "saving"}
              onUploadStart={() => setEditing(true)}
              canRemove={editing}
              initials={
                `${form.firstName?.[0] ?? ""}${form.lastName?.[0] ?? ""}`.toUpperCase() ||
                "?"
              }
              hint={
                serverProfile
                  ? "PNG, JPG or WebP · max 2 MB"
                  : "PNG or JPG · max 2 MB · preview only"
              }
              accept={
                embedded && section === "account"
                  ? "image/png,image/jpeg"
                  : "image/png,image/jpeg,image/webp"
              }
              maxFiles={1}
              maxBytes={2_000_000}
              imagesOnly
              error={t(errors.profileImage)}
              value={
                photoPreview
                  ? [
                      {
                        id: "profile-photo",
                        name: t("Profile photo"),
                        previewUrl: photoPreview,
                      },
                    ]
                  : []
              }
              onChange={(files) => {
                const next = files[0]?.previewUrl || "";
                setPhotoPreview(next);
                setPhotoChange({ file: files[0]?.file ?? null });
                updateField("profileImage", next);
                setErrors((prev) => {
                  const copy = { ...prev };
                  delete copy.profileImage;
                  return copy;
                });
              }}
            />
          )}

          <fieldset
            className={embedded ? "settings-edit-fields" : "contents"}
            disabled={!editing || status === "saving"}
          >
            {section === "account" ? (
              <div className="settings-grid settings-account-fields">
                <Field
                  id="firstName"
                  label={t("First name")}
                  value={form.firstName}
                  error={t(errors.firstName)}
                  onChange={(v) => updateField("firstName", v)}
                />
                <Field
                  id="lastName"
                  label={t("Last name")}
                  value={form.lastName}
                  error={t(errors.lastName)}
                  onChange={(v) => updateField("lastName", v)}
                />
                {additionalFields}
              </div>
            ) : (
              section !== "professional" && (
                <Field
                  id="displayName"
                  label={t("Display name")}
                  value={form.displayName}
                  error={t(errors.displayName)}
                  onChange={(v) => updateField("displayName", v)}
                />
              )
            )}

            {section !== "account" && (
              <>
                {role === "client" ? (
                  <Field
                    id="organizationName"
                    label={t("Organization")}
                    value={form.organizationName}
                    error={t(errors.organizationName)}
                    onChange={(v) => updateField("organizationName", v)}
                  />
                ) : null}

                <Field
                  id="headline"
                  label={t("Headline")}
                  value={form.headline}
                  onChange={(v) => updateField("headline", v)}
                />

                <TextArea
                  id="shortBio"
                  label={t("Short bio")}
                  value={form.shortBio}
                  error={t(errors.shortBio)}
                  onChange={(v) => updateField("shortBio", v)}
                  rows={3}
                />

                <TextArea
                  id="aboutText"
                  label={t("About (separate paragraphs with a blank line)")}
                  value={form.aboutText}
                  onChange={(v) => updateField("aboutText", v)}
                  rows={5}
                />
                {role === "student" && (
                  <>
                    <TextArea
                      id="experience"
                      label={t("Experience")}
                      value={form.experience}
                      onChange={(v) => updateField("experience", v)}
                    />
                    <Field
                      id="fieldOfStudy"
                      label={t("Education")}
                      value={form.fieldOfStudy}
                      onChange={(v) => updateField("fieldOfStudy", v)}
                    />
                    <Field
                      id="yearLabel"
                      label={t("Study year or qualification")}
                      value={form.yearLabel}
                      onChange={(v) => updateField("yearLabel", v)}
                    />
                  </>
                )}

                {role === "student" ? (
                  <>
                    <Field
                      id="skillsText"
                      label={t("Skills (comma-separated)")}
                      value={form.skillsText}
                      error={t(errors.skillsText)}
                      onChange={(v) => updateField("skillsText", v)}
                    />
                    <div className="flex flex-wrap gap-2">
                      {SKILL_SUGGESTIONS.map((skill) => (
                        <button
                          key={skill}
                          type="button"
                          className="rounded-full bg-surface-muted px-3 py-1 text-xs font-medium text-miu-black hover:bg-miu-red-tint"
                          onClick={() => {
                            const current = form.skillsText
                              .split(",")
                              .map((s) => s.trim())
                              .filter(Boolean);
                            if (!current.includes(skill)) {
                              updateField(
                                "skillsText",
                                [...current, skill].join(", "),
                              );
                            }
                          }}
                        >
                          + {skill}
                        </button>
                      ))}
                    </div>
                    <Field
                      id="availability"
                      label={t("Availability")}
                      value={form.availability}
                      error={t(errors.availability)}
                      onChange={(v) => updateField("availability", v)}
                    />
                    <Field
                      id="rateEGP"
                      label={t(
                        section === "professional"
                          ? "Hourly rate (EGP)"
                          : "Indicative rate (EGP)",
                      )}
                      value={form.rateEGP}
                      error={t(errors.rateEGP)}
                      onChange={(v) => updateField("rateEGP", v)}
                      inputMode="numeric"
                    />
                    <Field
                      id="languagesText"
                      label={t("Languages (comma-separated)")}
                      value={form.languagesText}
                      onChange={(v) => updateField("languagesText", v)}
                    />
                  </>
                ) : null}
              </>
            )}

            {section !== "professional" &&
              !(section === "account" && additionalFields) && (
                <Field
                  id="location"
                  label={t("Location")}
                  value={form.location}
                  onChange={(v) => updateField("location", v)}
                />
              )}

            {section !== "account" && (
              <>
                <Field
                  id="github"
                  label={t("GitHub URL")}
                  value={form.github}
                  onChange={(v) => updateField("github", v)}
                  placeholder={t("https://github.com/your-handle")}
                />
                <Field
                  id="linkedin"
                  label={t("LinkedIn URL")}
                  value={form.linkedin}
                  onChange={(v) => updateField("linkedin", v)}
                  placeholder={t("https://linkedin.com/in/your-handle")}
                />
                <Field
                  id="portfolio"
                  label={t(
                    role === "client" ? t("Website URL") : t("Portfolio URL"),
                  )}
                  value={form.portfolio}
                  onChange={(v) => updateField("portfolio", v)}
                  placeholder={t(
                    "https://your-site.example (demo .example stays non-clickable)",
                  )}
                />
                <p className="text-xs text-ink-secondary">
                  {t("Safe http(s) links open in a new tab. Domains ending in")}{" "}
                  <span className="font-medium">{t(".example")}</span>{" "}
                  {t("are treated as demo-only.")}
                </p>
              </>
            )}
          </fieldset>
          {message ? (
            <p
              className={`text-sm ${status === "error" ? "text-[var(--theme-danger-text,var(--color-danger))]" : "text-[var(--theme-success-text,var(--color-success))]"}`}
              role={status === "error" ? "alert" : "status"}
            >
              {t(message)}
              {status === "error" && serverProfile && (
                <>
                  {" "}
                  <button
                    type="button"
                    className="profile-text-action font-semibold underline"
                    onClick={handleSubmit}
                  >
                    {t("Retry")}
                  </button>
                </>
              )}
            </p>
          ) : null}

          {serverProfile && section !== "account" && (
            <label className="flex items-center gap-2 text-sm text-miu-black">
              <input
                type="checkbox"
                checked={serverMeta.isPublic}
                disabled={!editing || status === "saving"}
                onChange={(event) =>
                  setServerMeta((current) => ({
                    ...current,
                    isPublic: event.target.checked,
                  }))
                }
              />
              {t("Publish my profile so visitors can see it")}
            </label>
          )}
          {editing && !(embedded && section === "account") && formActions}
        </form>
      </div>
    </div>
  );
}

function Field({ id, label, value, onChange, error, inputMode, placeholder }) {
  const { t } = useLanguage();

  return (
    <div className="space-y-2">
      <label htmlFor={id} className="text-sm font-semibold text-miu-black">
        {t(label)}
      </label>
      <input
        id={id}
        value={value}
        inputMode={inputMode}
        placeholder={t(placeholder)}
        onChange={(e) => onChange(e.target.value)}
        className="h-11 w-full rounded-lg border border-border-soft px-3 text-sm text-miu-black focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-miu-red"
      />
      {error ? (
        <p
          className="text-sm text-[var(--theme-danger-text,var(--color-danger))]"
          role="alert"
        >
          {t(error)}
        </p>
      ) : null}
    </div>
  );
}

function TextArea({ id, label, value, onChange, error, rows = 4 }) {
  const { t } = useLanguage();

  return (
    <div className="space-y-2">
      <label htmlFor={id} className="text-sm font-semibold text-miu-black">
        {t(label)}
      </label>
      <textarea
        id={id}
        rows={rows}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-lg border border-border-soft px-3 py-2 text-sm text-miu-black focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-miu-red"
      />
      {error ? (
        <p
          className="text-sm text-[var(--theme-danger-text,var(--color-danger))]"
          role="alert"
        >
          {t(error)}
        </p>
      ) : null}
    </div>
  );
}
