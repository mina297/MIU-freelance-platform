import { useLanguage } from "../../i18n/LanguageContext.js";
import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ClipboardList,
  Sparkles,
} from "lucide-react";
import { useAuth } from "../../hooks/useAuth.js";
import Input from "../../components/ui/Input.jsx";
import Textarea from "../../components/ui/Textarea.jsx";
import Select from "../../components/ui/Select.jsx";
import Checkbox from "../../components/ui/Checkbox.jsx";
import Button from "../../components/ui/Button.jsx";
import {
  marketplaceCategories,
  marketplaceSkills,
} from "../../data/fixtures/marketplace.js";
import { formatEGP } from "../../utils/formatEGP.js";
import { formatDate } from "../../utils/formatDate.js";
import {
  projectFormValues,
  clientEligibility,
  localDate,
  normalizeProject,
  validateProject,
} from "./projectCreation.js";
import { useRemoteData } from "../../hooks/useRemoteData.js";
import {
  fieldErrors,
  getProject,
  projectFailure,
  projectToFormValues,
  publishProjectBrief,
  saveProjectDraft,
  updateProject,
} from "../../api/projectsApi.js";
import LoadingState from "../../components/feedback/LoadingState.jsx";
import ErrorState from "../../components/feedback/ErrorState.jsx";

const FIELDS = [
  "title",
  "description",
  "categoryId",
  "requiredSkillIds",
  "scope",
  "deliverables",
  "budgetEGP",
  "deadline",
];
import "./project-create.css";

function ProjectBrief({ values }) {
  const { t, locale } = useLanguage();

  const brief = normalizeProject(values);
  return (
    <div className="project-create__brief">
      <span className="project-create__eyebrow">
        {marketplaceCategories.find(({ id }) => id === brief.categoryId)?.label}
      </span>
      <h2>{brief.title}</h2>
      <p className="project-create__prose">{brief.description}</p>
      <div className="project-create__facts">
        <div>
          <span>{t("PROJECT BUDGET")}</span>
          <strong>{formatEGP(brief.budgetEGP, locale)}</strong>
        </div>
        <div>
          <span>{t("DEADLINE")}</span>
          <strong>{formatDate(brief.deadline, locale)}</strong>
        </div>
      </div>
      <h3>{t("Scope of work")}</h3>
      <p className="project-create__prose">{brief.scope}</p>
      <h3>{t("Expected deliverables")}</h3>
      <ul>
        {brief.deliverables.map((item, index) => (
          <li key={index}>{item}</li>
        ))}
      </ul>
      <h3>{t("Required skills")}</h3>
      <div className="project-create__skills">
        {brief.requiredSkillIds.map((id) => (
          <span key={id}>
            {marketplaceSkills.find((skill) => skill.id === id)?.label}
          </span>
        ))}
      </div>
    </div>
  );
}

function ProjectCreateForm({ record }) {
  const { t } = useLanguage();

  const { session } = useAuth();
  const [values, setValues] = useState(() =>
    record ? projectToFormValues(record) : projectFormValues(null),
  );
  const [isPublished] = useState(record?.status === "open");
  const [savedId, setSavedId] = useState(
    record?.status === "draft" ? record.id : null,
  );
  const [notice, setNotice] = useState("");
  const [step, setStep] = useState("edit");
  const [errors, setErrors] = useState({});
  const [published, setPublished] = useState(null);
  const [saving, setSaving] = useState(false);
  const [minimumDeadline] = useState(() => {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    return localDate(tomorrow);
  });
  const heading = useRef(null);
  const form = useRef(null);
  useEffect(() => {
    heading.current?.focus();
  }, [step]);
  useEffect(() => {
    if (step !== "edit") return;
    const first = Object.keys(errors).find((name) => name !== "session");
    if (first === "requiredSkillIds")
      form.current?.querySelector('input[name="requiredSkillIds"]')?.focus();
    else if (first) form.current?.elements.namedItem(first)?.focus();
  }, [step, errors]);
  const setField = (name, value) => {
    setNotice("");
    setValues((current) => ({ ...current, [name]: value }));
  };
  const fields = (name, label, extra = {}) => ({
    id: `project-${name}`,
    name,
    label,
    required: true,
    value: values[name],
    error: errors[name],
    onChange: (event) => setField(name, event.target.value),
    ...extra,
  });

  function report(nextErrors) {
    setErrors(nextErrors);
  }
  /** Server errors → the form's fields, with the overall message in `session`. */
  function reportFailure(result) {
    report({ ...fieldErrors(result, FIELDS), session: projectFailure(result) });
  }
  function preview(event) {
    event.preventDefault();
    const access = clientEligibility(session);
    const nextErrors = {
      ...validateProject(values),
      ...(access ? { session: access } : {}),
    };
    report(nextErrors);
    if (!Object.keys(nextErrors).length) setStep("preview");
  }
  async function publish() {
    if (saving) return;
    setSaving(true);
    const result = isPublished
      ? await updateProject(record.id, values)
      : await publishProjectBrief(savedId, values);
    setSaving(false);
    if (result.draftId) setSavedId(result.draftId);
    if (result.ok) {
      setPublished(result.data);
      setStep("success");
    } else {
      setStep("edit");
      reportFailure(result);
    }
  }
  async function saveDraft() {
    if (saving) return;
    setSaving(true);
    const result = await saveProjectDraft(savedId, values);
    setSaving(false);
    if (result.ok) {
      setSavedId(result.data.id);
      setErrors({});
      setNotice("Draft saved. You can reopen it from My projects.");
    } else reportFailure(result);
  }
  return (
    <div className="project-create">
      <main>
        <section className="project-create__hero">
          <div className="project-create__container">
            <div className="project-create__hero-links">
              <Link to="/projects">
                <ArrowLeft size={16} aria-hidden="true" /> {t("Back to marketplace")}
              </Link>
              <Link to="/client/projects">{t("My projects")}</Link>
            </div>
            <p className="project-create__eyebrow">
              {t("THE CLIENT WORKSPACE")}
            </p>
            <h1 ref={heading} tabIndex={-1}>
              {step === "success" ? (
                <>
                  {t("Your next idea.")}
                  <br />
                  <em>{t("Ready to discover.")}</em>
                </>
              ) : isPublished ? (
                <>
                  {t("Refine your project.")}
                  <br />
                  <em>{t("Keep the vision clear.")}</em>
                </>
              ) : (
                <>
                  {t("A great project starts")}
                  <br />
                  <em>{t("with a clear brief.")}</em>
                </>
              )}
            </h1>
            <p>
              {t(
                "Turn your idea into an opportunity for student talent. Define the work, set your budget, and make the next move.",
              )}
            </p>
          </div>
        </section>
        <div className="project-create__container project-create__workspace">
          <ol
            className="project-create__steps"
            aria-label={t("Project creation progress")}
          >
            {[
              ["edit", "Write your brief"],
              ["preview", "Review the details"],
              ["success", isPublished ? "Save changes" : "Publish"],
            ].map(([id, title], index) => (
              <li key={id} aria-current={step === id ? "step" : undefined}>
                <span>
                  {step === "success" ? (
                    <Check size={16} aria-hidden="true" />
                  ) : (
                    `0${index + 1}`
                  )}
                </span>
                {t(title)}
              </li>
            ))}
          </ol>
          <div className="project-create__columns">
            <section
              className="project-create__panel"
              aria-label={t("Project creation")}
            >
              <div className="project-create__panel-title">
                <ClipboardList aria-hidden="true" />
                <div>
                  <p className="project-create__eyebrow">
                    {step === "edit"
                      ? t("MAKE IT SPECIFIC")
                      : t("YOUR PROJECT BRIEF")}
                  </p>
                  <h2>
                    {step === "edit"
                      ? isPublished
                        ? t("Update your project brief")
                        : t("Tell us what you’re building")
                      : step === "preview"
                        ? t("One last look before publishing")
                        : isPublished
                          ? t("Changes saved")
                          : t("Published")}
                  </h2>
                </div>
              </div>
              {step === "edit" ? (
                <form ref={form} noValidate onSubmit={preview}>
                  <div className="project-create__fields">
                    <p role="status">{t(notice)}</p>
                    {Object.keys(errors).length > 0 && (
                      <p role="alert" className="project-create__alert">
                        {t(
                          errors.session ??
                            "Check the highlighted fields before continuing.",
                        )}
                      </p>
                    )}
                    <Input
                      {...fields("title", "Project title", {
                        maxLength: 120,
                        placeholder:
                          "e.g. Build a website for our next campus event",
                      })}
                    />
                    <Textarea
                      {...fields("description", "Project description", {
                        maxLength: 2000,
                        rows: 4,
                        helperText:
                          "Give students a clear overview of the problem and your goal.",
                      })}
                    />
                    <Select {...fields("categoryId", "Project category")}>
                      <option value="">{t("Choose a category")}</option>
                      {marketplaceCategories.map(({ id, label }) => (
                        <option key={id} value={id}>
                          {t(label)}
                        </option>
                      ))}
                    </Select>
                    <fieldset
                      className="project-create__skill-picker"
                      aria-describedby={
                        errors.requiredSkillIds
                          ? "project-skills-error"
                          : "project-skills-help"
                      }
                    >
                      <legend>{t("Required skills *")}</legend>
                      <p id="project-skills-help">
                        {t("Select the skills your project needs.")}
                      </p>
                      <div>
                        {marketplaceSkills.map(({ id, label }) => (
                          <Checkbox
                            key={id}
                            name="requiredSkillIds"
                            label={t(label)}
                            checked={values.requiredSkillIds.includes(id)}
                            onChange={(event) =>
                              setField(
                                "requiredSkillIds",
                                event.target.checked
                                  ? [...values.requiredSkillIds, id]
                                  : values.requiredSkillIds.filter(
                                      (skill) => skill !== id,
                                    ),
                              )
                            }
                          />
                        ))}
                      </div>
                      {errors.requiredSkillIds && (
                        <p
                          id="project-skills-error"
                          className="project-create__error"
                        >
                          {errors.requiredSkillIds}
                        </p>
                      )}
                    </fieldset>
                    <Textarea
                      {...fields("scope", "Scope of work", {
                        maxLength: 5000,
                        rows: 4,
                        helperText:
                          "Describe the tasks, boundaries, and anything already available.",
                      })}
                    />
                    <Textarea
                      {...fields("deliverables", "Expected deliverables", {
                        maxLength: 3000,
                        rows: 4,
                        helperText:
                          "One deliverable per line. What should you receive at the end?",
                      })}
                    />
                    <div className="project-create__field-row">
                      <Input
                        {...fields("budgetEGP", "Total budget (EGP)", {
                          inputMode: "decimal",
                          placeholder: "6000.00",
                        })}
                      />
                      <Input
                        {...fields("deadline", "Project deadline", {
                          type: "date",
                          min: minimumDeadline,
                        })}
                      />
                    </div>
                  </div>
                  <div className="project-create__actions">
                    {!isPublished && (
                      <Button
                        variant="outline"
                        disabled={saving}
                        onClick={saveDraft}
                      >
                        {saving ? t("Saving…") : t("Save draft")}
                      </Button>
                    )}
                    <Button type="submit">
                      {t("Preview project")}{" "}
                      <ArrowRight size={17} aria-hidden="true" />
                    </Button>
                  </div>
                </form>
              ) : step === "preview" ? (
                <>
                  <ProjectBrief values={values} />
                  <div className="project-create__actions">
                    <Button
                      variant="outline"
                      onClick={() => {
                        setErrors({});
                        setStep("edit");
                      }}
                    >
                      {t("Edit brief")}
                    </Button>
                    <Button onClick={publish} disabled={saving}>
                      {saving
                        ? t("Saving…")
                        : isPublished
                          ? t("Save changes")
                          : t("Publish project")}{" "}
                      <ArrowRight size={17} aria-hidden="true" />
                    </Button>
                  </div>
                </>
              ) : (
                <div className="project-create__brief">
                  <p role="status">
                    {isPublished
                      ? t("Your changes are saved and visible to students.")
                      : t(
                          "Your project is published. Students can now find it and send proposals.",
                        )}
                  </p>
                  <h3>{published.title}</h3>
                  <div className="project-create__success-links">
                    <Link to={`/projects/${published.id}`}>
                      {t("View your project")}{" "}
                      <ArrowRight size={17} aria-hidden="true" />
                    </Link>
                    <Link to="/projects">{t("Browse projects")}</Link>
                    <Link to="/client/projects">{t("My projects")}</Link>
                  </div>
                </div>
              )}
            </section>
            <aside className="project-create__aside">
              <div className="project-create__tip">
                <Sparkles aria-hidden="true" />
                <p className="project-create__eyebrow">
                  {t("A BETTER BRIEF. A BETTER FIT.")}
                </p>
                <h2>
                  {t("Make room for")}
                  <br />
                  <em>{t("great work.")}</em>
                </h2>
                <p>
                  {t(
                    "Be clear about the outcome. Give students enough context to propose a thoughtful approach.",
                  )}
                </p>
                <ul>
                  <li>{t("Describe success, not just tasks.")}</li>
                  <li>{t("Keep the scope achievable.")}</li>
                  <li>{t("Allow time for feedback.")}</li>
                </ul>
              </div>
              <div className="project-create__disclosure">
                <strong>{t("Take your time")}</strong>
                <p>
                  {t(
                    "Save a draft whenever you need a break; only you can see it. Unsaved changes clear when you leave.",
                  )}
                </p>
              </div>
            </aside>
          </div>
        </div>
      </main>
    </div>
  );
}

function Unavailable() {
  const { t } = useLanguage();
  return (
    <main className="project-create">
      <div className="project-create__container project-create__brief">
        <h1 className="text-3xl font-bold">
          {t("Project unavailable for editing")}
        </h1>
        <p className="mt-4">
          {t(
            "You can edit only your own drafts and open projects. This project may be unavailable or no longer editable.",
          )}
        </p>
        <Link
          className="mt-6 inline-flex min-h-11 items-center text-[var(--theme-accent,var(--color-miu-red))] underline"
          to="/client/projects"
        >
          {t("Return to My projects")}
        </Link>
      </div>
    </main>
  );
}

const missing = () => Promise.resolve({ ok: true, data: null });

/** On the edit route the project loads from the API; `project` skips that (tests). */
export default function ProjectCreate({ project: suppliedProject }) {
  const { t } = useLanguage();

  const { session } = useAuth();
  const { projectId } = useParams();
  const remote = useRemoteData(
    projectId ? suppliedProject : { none: true },
    projectId ? () => getProject(projectId) : missing,
    projectId ?? "new",
  );
  if (projectId && remote.state === "loading")
    return (
      <main className="project-create">
        <div className="project-create__container project-create__brief">
          <LoadingState message={t("Loading project…")} />
        </div>
      </main>
    );
  if (projectId && remote.state === "error")
    return ["not_found", "forbidden"].includes(remote.reason) ? (
      <Unavailable />
    ) : (
      <main className="project-create">
        <div className="project-create__container project-create__brief">
          <ErrorState
            title={t("This project could not be loaded")}
            onRetry={remote.retry}
          />
        </div>
      </main>
    );
  const record = projectId ? remote.data : null;
  if (
    projectId &&
    (record?.clientId !== session.user?.id ||
      !["draft", "open"].includes(record?.status))
  )
    return <Unavailable />;
  return (
    <ProjectCreateForm
      key={`${session.user?.id ?? "anonymous"}:${projectId ?? "new"}`}
      record={record}
    />
  );
}
