import { useLanguage } from "../../i18n/LanguageContext.js";
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useAuth } from "../../hooks/useAuth.js";
import { useRemoteServiceData } from "./useRemoteServiceData.js";
import {
  createService,
  loadMyService,
  updateService,
} from "../../api/servicesApi.js";
import {
  marketplaceCategories,
  marketplaceSkills,
} from "../../data/fixtures/marketplace.js";
import LoadingState from "../../components/feedback/LoadingState.jsx";
import ErrorState from "../../components/feedback/ErrorState.jsx";
import {
  studentServiceAccess,
  serviceFormValues,
  validateService,
  newPackageRow,
  newExtraRow,
  featureLines,
} from "./serviceFormModel.js";
import Input from "../../components/ui/Input.jsx";
import Textarea from "../../components/ui/Textarea.jsx";
import Select from "../../components/ui/Select.jsx";
import Checkbox from "../../components/ui/Checkbox.jsx";
import Button from "../../components/ui/Button.jsx";
import ServicePackageComparison from "./ServicePackageComparison.jsx";
import { formatEGP } from "../../utils/formatEGP.js";
import "../projects/project-create.css";
import "./service-manage.css";

// A new service needs no request: it starts from empty values.
const NEW_SERVICE = Object.freeze({ services: [], servicePackages: [], serviceExtras: [] });

function Editor({ service, data, session }) {
  const { t, locale } = useLanguage();

  const navigate = useNavigate();
  const [values, setValues] = useState(() => serviceFormValues(service, data));
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState({});
  const [preview, setPreview] = useState(false);
  const heading = useRef(null);
  const form = useRef(null);
  useEffect(() => {
    heading.current?.focus();
  }, [preview]);
  useEffect(() => {
    if (Object.keys(errors).length) {
      const target =
        form.current?.querySelector('[aria-invalid="true"]') ??
        form.current?.querySelector('[role="alert"]');
      target?.focus();
    }
  }, [errors]);
  function check(event) {
    event.preventDefault();
    const next = validateService(values);
    setErrors(next);
    if (!Object.keys(next).length) setPreview(true);
  }
  async function save() {
    if (saving) return;
    setSaving(true);
    const result = service
      ? await updateService(service.id, values)
      : await createService(values);
    setSaving(false);
    if (!result.ok) {
      // Server field errors use the same names as the form (packages.0.name, ...).
      const fieldErrors = Object.fromEntries(
        (result.details ?? [])
          .filter((item) => item && typeof item.field === "string")
          .map((item) => [item.field, item.message]),
      );
      setErrors({
        ...fieldErrors,
        form:
          result.reason === "unavailable"
            ? "The service could not be reached. Check your connection and try again."
            : (result.message ?? "The service could not be saved."),
      });
      setPreview(false);
      return;
    }
    navigate("/student/services", { state: { serviceNotice: true } });
  }
  const field = (name, label, value, onChange, props = {}) => ({
    name,
    id: `service-${name}`,
    label,
    value,
    onChange,
    required: true,
    error: errors[name],
    ...props,
  });
  const mainField = (name, label, props) =>
    field(
      name,
      label,
      values[name],
      (event) =>
        setValues((current) => ({ ...current, [name]: event.target.value })),
      props,
    );
  const rowField = (group, index, name, label, props) =>
    field(
      `${group}.${index}.${name}`,
      label,
      values[group][index][name],
      (event) =>
        setValues((current) => ({
          ...current,
          [group]: current[group].map((row, i) =>
            i === index ? { ...row, [name]: event.target.value } : row,
          ),
        })),
      props,
    );
  const removeRow = (group, index) =>
    setValues((current) => ({
      ...current,
      [group]: current[group].filter((_, i) => i !== index),
    }));
  const previewPackages = preview
    ? values.packages
        .map((pack) => ({
          ...pack,
          includedFeatures: featureLines(pack.includedFeatures),
          priceEGP: Number(pack.priceEGP),
          deliveryDays: Number(pack.deliveryDays),
        }))
        .sort(
          (a, b) =>
            a.priceEGP - b.priceEGP ||
            a.deliveryDays - b.deliveryDays ||
            a.id.localeCompare(b.id),
        )
    : [];
  return (
    <main className="project-create service-manage">
      <section className="project-create__hero">
        <div className="project-create__container">
          <div className="project-create__hero-links">
            <Link to="/student/services">{t("My services")}</Link>
            <Link to="/services">{t("Public catalogue")}</Link>
          </div>
          <p className="project-create__eyebrow">
            {t("YOUR CRAFT, CLEARLY DEFINED")}
          </p>
          <h1 ref={heading} tabIndex={-1}>
            {preview
              ? t("See it take shape.")
              : service
                ? t("Refine your service.")
                : t("Make your skills")}
            <br />
            <em>
              {preview
                ? t("Before it goes live.")
                : service
                  ? t("Keep your edge.")
                  : t("a service worth choosing.")}
            </em>
          </h1>
          <p>
            {preview
              ? t(
                  "Private preview. Nothing is published or ordered by viewing this screen.",
                )
              : t(
                  "Define your scope, packages and optional extras. Keep every promise clear.",
                )}
          </p>
        </div>
      </section>
      <div className="project-create__container service-manage__body">
        <p className="service-manage__disclosure">
          {t(
            "Save requires a complete service and at least one valid package. New saves are private drafts until you publish them from My services. Unsaved values clear when you leave this page. Publishing requires approved student verification.",
          )}
        </p>
        {preview ? (
          <section className="project-create__panel service-manage__preview">
            <p className="project-create__eyebrow">
              {t("PRIVATE PREVIEW — NOT A PUBLICATION")}
            </p>
            <h2>{values.title}</h2>
            <p className="service-manage__description">{values.description}</p>
            <p>
              {session.user.displayName} ·{" "}
              {
                data.categories.find(({ id }) => id === values.categoryId)
                  ?.label
              }
            </p>
            <ServicePackageComparison packages={previewPackages} />
            <h3>{t("Optional extras")}</h3>
            {values.extras.length ? (
              <ul>
                {values.extras.map((extra) => (
                  <li key={extra.id}>
                    <strong>{extra.title}</strong> —{" "}
                    {formatEGP(Number(extra.additionalPriceEGP), locale)}, +
                    {extra.additionalDays} {t("days")}
                    <p>{extra.description}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <p>{t("No extras included.")}</p>
            )}
            <div className="project-create__success-links">
              <Button variant="outline" onClick={() => setPreview(false)}>
                {t("Continue editing")}
              </Button>
              <Button onClick={save} disabled={saving}>
                {saving
                  ? t("Saving…")
                  : service
                    ? t("Save service changes")
                    : t("Save private draft")}
              </Button>
            </div>
          </section>
        ) : (
          <form ref={form} noValidate onSubmit={check}>
            {Object.keys(errors).length > 0 && (
              <p role="alert" tabIndex={-1} className="project-create__alert">
                {errors.form ??
                  "Check the highlighted fields and package/extra information."}
              </p>
            )}
            <section className="project-create__panel service-manage__fields">
              <h2>{t("Service essentials")}</h2>
              <Input
                {...mainField("title", "Service title", { maxLength: 120 })}
              />
              <Textarea
                {...mainField("description", "Description and scope", {
                  rows: 6,
                  maxLength: 3000,
                })}
              />
              <Select {...mainField("categoryId", "Category")}>
                <option value="">{t("Choose category")}</option>
                {data.categories.map(({ id, label }) => (
                  <option key={id} value={id}>
                    {t(label)}
                  </option>
                ))}
              </Select>
              <fieldset>
                <legend>{t("Relevant skills (required)")}</legend>
                <div className="service-manage__skills">
                  {data.skills.map(({ id, label }, index) => (
                    <Checkbox
                      key={id}
                      name="skillIds"
                      label={t(label)}
                      checked={values.skillIds.includes(id)}
                      error={t(index === 0 ? errors.skillIds : undefined)}
                      onChange={(event) =>
                        setValues((current) => ({
                          ...current,
                          skillIds: event.target.checked
                            ? [...current.skillIds, id]
                            : current.skillIds.filter((skill) => skill !== id),
                        }))
                      }
                    />
                  ))}
                </div>
              </fieldset>
            </section>
            <section
              className="project-create__panel service-manage__fields"
              aria-labelledby="package-editor-title"
            >
              <div className="service-manage__section-heading">
                <div>
                  <h2 id="package-editor-title">{t("Service packages")}</h2>
                  <p>
                    {t(
                      "Define at least one complete option. These names and scopes are yours, not fixed platform tiers.",
                    )}
                  </p>
                </div>
                <Button
                  variant="outline"
                  onClick={() =>
                    setValues((current) => ({
                      ...current,
                      packages: [...current.packages, newPackageRow()],
                    }))
                  }
                >
                  {t("Add package")}
                </Button>
              </div>
              {errors.packages && (
                <p role="alert" className="project-create__alert">
                  {errors.packages}
                </p>
              )}
              {values.packages.map((pack, index) => (
                <fieldset className="service-manage__row" key={pack.id}>
                  <legend>
                    {t("Package")} {index + 1}
                  </legend>
                  <Input
                    {...rowField("packages", index, "name", "Package name", {
                      maxLength: 120,
                    })}
                  />
                  <Textarea
                    {...rowField(
                      "packages",
                      index,
                      "description",
                      "Package scope",
                      { rows: 3, maxLength: 2000 },
                    )}
                  />
                  <Textarea
                    {...rowField(
                      "packages",
                      index,
                      "includedFeatures",
                      "Included deliverables",
                      {
                        rows: 3,
                        helperText: "One deliverable per line.",
                        maxLength: 3000,
                      },
                    )}
                  />
                  <div className="project-create__field-row">
                    <Input
                      {...rowField(
                        "packages",
                        index,
                        "priceEGP",
                        "Package price (EGP)",
                        { inputMode: "decimal" },
                      )}
                    />
                    <Input
                      {...rowField(
                        "packages",
                        index,
                        "deliveryDays",
                        "Delivery estimate (days)",
                        { inputMode: "numeric" },
                      )}
                    />
                  </div>
                  <Button
                    variant="ghost"
                    onClick={() => removeRow("packages", index)}
                  >
                    {t("Remove package")} {index + 1}
                  </Button>
                </fieldset>
              ))}
            </section>
            <section
              className="project-create__panel service-manage__fields"
              aria-labelledby="extra-editor-title"
            >
              <div className="service-manage__section-heading">
                <div>
                  <h2 id="extra-editor-title">{t("Optional extras")}</h2>
                  <p>
                    {t(
                      "Additional scope and time. Leave this empty when no extras are offered.",
                    )}
                  </p>
                </div>
                <Button
                  variant="outline"
                  onClick={() =>
                    setValues((current) => ({
                      ...current,
                      extras: [...current.extras, newExtraRow()],
                    }))
                  }
                >
                  {t("Add extra")}
                </Button>
              </div>
              {errors.extras && (
                <p role="alert" className="project-create__alert">
                  {errors.extras}
                </p>
              )}
              {values.extras.map((extra, index) => (
                <fieldset className="service-manage__row" key={extra.id}>
                  <legend>
                    {t("Extra")} {index + 1}
                  </legend>
                  <Input
                    {...rowField("extras", index, "title", "Extra name", {
                      maxLength: 120,
                    })}
                  />
                  <Textarea
                    {...rowField(
                      "extras",
                      index,
                      "description",
                      "Extra scope",
                      { rows: 3, maxLength: 2000 },
                    )}
                  />
                  <div className="project-create__field-row">
                    <Input
                      {...rowField(
                        "extras",
                        index,
                        "additionalPriceEGP",
                        "Additional price (EGP)",
                        { inputMode: "decimal" },
                      )}
                    />
                    <Input
                      {...rowField(
                        "extras",
                        index,
                        "additionalDays",
                        "Additional days",
                        { inputMode: "numeric" },
                      )}
                    />
                  </div>
                  <Button
                    variant="ghost"
                    onClick={() => removeRow("extras", index)}
                  >
                    {t("Remove extra")} {index + 1}
                  </Button>
                </fieldset>
              ))}
            </section>
            <div className="project-create__actions">
              <Link to="/student/services">{t("Discard unsaved changes")}</Link>
              <Button type="submit">{t("Preview service")}</Button>
            </div>
          </form>
        )}
      </div>
    </main>
  );
}

export default function ServiceForm({ data: suppliedData }) {
  const { t } = useLanguage();

  const { serviceId } = useParams();
  const { session } = useAuth();
  const access = studentServiceAccess(session);
  const remote = useRemoteServiceData(
    serviceId ? suppliedData : (suppliedData ?? NEW_SERVICE),
    () => loadMyService(serviceId, session.user),
    serviceId ?? "new",
  );
  const recovery = (message) => (
    <main className="project-create">
      <div className="project-create__container service-manage__recovery">
        <h1>{t("Service unavailable for editing")}</h1>
        {message}
        <Link to="/student/services">{t("Return to My services")}</Link>
      </div>
    </main>
  );
  if (access) return recovery(<p>{t(access)}</p>);
  if (remote.state === "loading")
    return recovery(<LoadingState message={t("Loading your service…")} />);
  if (remote.state === "error" && remote.reason !== "not_found")
    return recovery(
      <ErrorState
        title={t("Your service could not be loaded")}
        onRetry={remote.retry}
      />,
    );
  const service = serviceId
    ? (remote.data?.services.find(
        (item) =>
          item.id === serviceId && item.studentId === session.user.id,
      ) ?? null)
    : null;
  if (serviceId && !service)
    return recovery(
      <p>
        {t("This service is unavailable or does not belong to your account.")}
      </p>,
    );
  return (
    <Editor
      key={`${session.user.id}:${serviceId ?? "new"}`}
      service={service}
      data={{
        // Same IDs as the backend taxonomy (backend/prisma/taxonomy.js); the form
        // validates against these lists too.
        categories: marketplaceCategories,
        skills: marketplaceSkills,
        ...remote.data,
      }}
      session={session}
    />
  );
}
