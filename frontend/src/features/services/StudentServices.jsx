import { useLanguage } from "../../i18n/LanguageContext.js";
import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useAuth } from "../../hooks/useAuth.js";
import { useRemoteServiceData } from "./useRemoteServiceData.js";
import { studentServiceAccess } from "./serviceFormModel.js";
import {
  loadMyServices,
  pauseService,
  publishService,
  removeService,
} from "../../api/servicesApi.js";
import LoadingState from "../../components/feedback/LoadingState.jsx";
import ErrorState from "../../components/feedback/ErrorState.jsx";
import Button from "../../components/ui/Button.jsx";
import Input from "../../components/ui/Input.jsx";
import Select from "../../components/ui/Select.jsx";
import Modal from "../../components/ui/Modal.jsx";
import { startingPackage } from "./serviceCatalogueModel.js";
import { formatEGP } from "../../utils/formatEGP.js";
import "../projects/project-create.css";
import "./service-manage.css";

const ACTIONS = { publish: publishService, pause: pauseService, remove: removeService };

/** Why an action is not offered for a listing's current status (the server rechecks). */
function actionError(service, action) {
  if (action === "pause" && service.status !== "published")
    return "Only published services can be paused.";
  if (action === "publish" && !["draft", "paused"].includes(service.status))
    return "Only drafts or paused services can be published.";
  return null;
}

function failureMessage(result) {
  if (result.reason === "unavailable")
    return "The service could not be reached. Check your connection and try again.";
  if (result.reason === "unauthorized") return "Your session ended. Sign in again.";
  return result.message ?? "This change could not be saved. Reload and try again.";
}

function ServiceActions({ service, onResult }) {
  const { t } = useLanguage();

  const [action, setAction] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const keepButton = useRef(null);
  function close() {
    if (busy) return;
    setAction(null);
    setError("");
  }
  async function confirm() {
    if (busy) return;
    setBusy(true);
    const result = await ACTIONS[action](service.id);
    setBusy(false);
    if (!result.ok) {
      setError(failureMessage(result));
      return;
    }
    const completed = action;
    setAction(null);
    setError("");
    onResult(
      t("{title}: {status}.", {
        title: service.title,
        status: t(
          completed === "remove"
            ? "Removed"
            : completed === "pause"
              ? "Paused"
              : "Published",
        ),
      }),
      service.id,
    );
  }
  return (
    <div className="service-manage__actions">
      <div className="project-create__success-links">
        <Link to={`/student/services/${service.id}/edit`}>
          {t("Edit service")}
        </Link>
        {[service.status === "published" ? "pause" : "publish", "remove"].map(
          (item) => {
            const reason = actionError(service, item);
            return (
              <div key={item}>
                <Button
                  variant={item === "remove" ? "ghost" : "outline"}
                  disabled={!!reason}
                  onClick={() => {
                    setAction(item);
                    setError("");
                  }}
                >
                  {item === "publish"
                    ? t("Publish service")
                    : item === "pause"
                      ? t("Pause service")
                      : t("Remove service")}
                </Button>
                {reason && <p className="service-manage__help">{t(reason)}</p>}
              </div>
            );
          },
        )}
      </div>
      <Modal
        open={!!action}
        onClose={close}
        initialFocusRef={keepButton}
        title={t("{value0} this service?", {
          value0:
            action === "publish"
              ? "Publish"
              : action === "pause"
                ? "Pause"
                : "Remove",
        })}
        description={t(
          action === "remove"
            ? t(
                "This permanently removes the listing and its packages and extras. A service that already has orders cannot be removed; pause it instead.",
              )
            : action === "pause"
              ? "The listing will disappear from public discovery. Existing orders are not cancelled or changed."
              : "The service and its current package terms will appear in public discovery. No order or payment is created.",
        )}
        actions={
          <>
            <Button
              variant="outline"
              ref={keepButton}
              onClick={close}
              disabled={busy}
            >
              {t("Keep service unchanged")}
            </Button>
            <Button
              variant={action === "remove" ? "destructive" : "primary"}
              onClick={confirm}
              disabled={busy}
            >
              {t("Confirm")} {action}
            </Button>
          </>
        }
      >
        <p className="font-semibold">{service.title}</p>
        {error && (
          <p role="alert" className="project-create__alert">
            {t(error)}
          </p>
        )}
      </Modal>
    </div>
  );
}

function Workspace({ data: suppliedData }) {
  const { t, locale } = useLanguage();

  const { session } = useAuth();
  const location = useLocation();
  const remote = useRemoteServiceData(
    suppliedData,
    () => loadMyServices(session.user),
    session.user.id,
  );
  const data = remote.data;
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [notice, setNotice] = useState("");
  const heading = useRef(null);
  const resultsHeading = useRef(null);
  const [actionCount, setActionCount] = useState(0);
  useEffect(() => {
    heading.current?.focus();
  }, []);
  useEffect(() => {
    if (actionCount) resultsHeading.current?.focus();
  }, [actionCount]);
  const own = (data?.services ?? []).filter(
    (service) => service.studentId === session.user.id,
  );
  const visible = own
    .filter(
      (service) =>
        (status === "all" || service.status === status) &&
        `${service.title} ${service.description}`
          .toLocaleLowerCase()
          .includes(query.trim().toLocaleLowerCase()),
    )
    .sort(
      (a, b) =>
        b.updatedAt.localeCompare(a.updatedAt) || a.id.localeCompare(b.id),
    );
  return (
    <main className="project-create service-manage">
      <section className="project-create__hero">
        <div className="project-create__container">
          <div className="project-create__hero-links">
            <Link to="/services">{t("Public catalogue")}</Link>
            <Link to="/student/dashboard">{t("My workspace")}</Link>
          </div>
          <p className="project-create__eyebrow">
            {t("YOUR SKILLS. YOUR OWN STOREFRONT.")}
          </p>
          <h1 ref={heading} tabIndex={-1}>
            {t("Shape your craft.")}
            <br />
            <em>{t("Share your services.")}</em>
          </h1>
          <p>
            {t(
              "Prepare a clear offer, manage its packages, and choose when it is visible.",
            )}
          </p>
          <Link className="service-manage__create" to="/student/services/new">
            {t("Create a service")}
          </Link>
        </div>
      </section>
      <div className="project-create__container service-manage__body">
        <p className="service-manage__disclosure">
          {t(
            "Drafts and paused listings are not public. Publishing, pausing or editing a service never cancels or reprices an existing order.",
          )}
        </p>
        {location.state?.serviceNotice && (
          <p className="service-manage__disclosure">
            {t(
              "Your service was saved. New drafts must be published to appear publicly.",
            )}
          </p>
        )}
        <p role="status">{t(notice)}</p>
        <section
          className="project-create__panel service-manage__filters"
          aria-label={t("Filter your services")}
        >
          <Input
            label={t("Search your services")}
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          <Select
            label={t("Service status")}
            value={status}
            onChange={(event) => setStatus(event.target.value)}
          >
            {["all", "draft", "published", "paused"].map((item) => (
              <option key={item} value={item}>
                {item === "all"
                  ? t("All statuses")
                  : item[0].toUpperCase() + item.slice(1)}
              </option>
            ))}
          </Select>
          <Button
            variant="outline"
            onClick={() => {
              setQuery("");
              setStatus("all");
            }}
          >
            {t("Reset filters")}
          </Button>
        </section>
        <section aria-labelledby="my-services-heading">
          <div className="service-manage__section-heading">
            <h2 id="my-services-heading" ref={resultsHeading} tabIndex={-1}>
              {t("My services")}
            </h2>
            <p>
              {visible.length} {t("of")} {own.length} {t("services shown")}
            </p>
          </div>
          {remote.state === "loading" && (
            <LoadingState message={t("Loading your services…")} />
          )}
          {remote.state === "error" && (
            <ErrorState
              title={t("Your services could not be loaded")}
              onRetry={remote.retry}
            />
          )}
          <div className="service-manage__list">
            {visible.map((service) => {
              const pack = startingPackage(service.id, data);
              return (
                <article
                  className="project-create__panel service-manage__card"
                  key={service.id}
                >
                  <div className="service-manage__section-heading">
                    <p className="project-create__eyebrow">
                      {t(service.status)}
                    </p>
                    <span>
                      {pack
                        ? `From ${formatEGP(pack.priceEGP, locale)}`
                        : t("Price unavailable")}
                    </span>
                  </div>
                  <h3>{service.title}</h3>
                  <p className="service-manage__description">
                    {service.description}
                  </p>
                  {service.status === "published" && (
                    <Link to={`/services/${service.id}`}>
                      {t("View public service")}
                    </Link>
                  )}
                  <ServiceActions
                    service={service}
                    onResult={(message) => {
                      setNotice(message);
                      setActionCount((count) => count + 1);
                      remote.retry();
                    }}
                  />
                </article>
              );
            })}
          </div>
          {remote.state === "ready" && !visible.length && (
            <div className="project-create__panel service-manage__card">
              <h3>
                {own.length
                  ? t("No matching services")
                  : t("Your storefront starts here")}
              </h3>
              <p>
                {own.length
                  ? t("Try another title or reset your filters.")
                  : t("Create a private draft and preview your first service.")}
              </p>
              <Link to="/student/services/new">{t("Create a service")}</Link>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}

export default function StudentServices({ data }) {
  const { t } = useLanguage();
  const { session } = useAuth();
  const access = studentServiceAccess(session);
  if (access)
    return (
      <main className="project-create">
        <div className="project-create__container service-manage__recovery">
          <h1>{t("My services")}</h1>
          <p>{t(access)}</p>
        </div>
      </main>
    );
  return <Workspace key={session.user.id} data={data} />;
}
