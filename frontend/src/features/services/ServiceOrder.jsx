import { useLanguage } from "../../i18n/LanguageContext.js";
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useAuth } from "../../hooks/useAuth.js";
import { ROLES } from "../auth/session.js";
import { useRemoteServiceData } from "./useRemoteServiceData.js";
import { publicServiceDetails } from "./serviceDetailsModel.js";
import { newIdempotencyKey } from "../../api/apiClient.js";
import {
  loadServiceDetails,
  orderService,
  quoteService,
} from "../../api/servicesApi.js";
import { formatEGP } from "../../utils/formatEGP.js";
import RadioGroup from "../../components/ui/RadioGroup.jsx";
import Checkbox from "../../components/ui/Checkbox.jsx";
import Button from "../../components/ui/Button.jsx";
import Modal from "../../components/ui/Modal.jsx";
import LoadingState from "../../components/feedback/LoadingState.jsx";
import ErrorState from "../../components/feedback/ErrorState.jsx";
import "../projects/project-create.css";
import "./service-order.css";

/** What a failed quote or order means to the client. The server message wins when it has one. */
function orderFailureMessage(result) {
  if (result.reason === "unauthorized") return "Your session ended. Sign in again to order.";
  if (result.reason === "unavailable")
    return "The service could not be reached. Check your connection and try again.";
  if (result.reason === "rate_limited") return "Too many attempts. Wait a moment and try again.";
  if (result.reason === "not_found") return "This service or its packages are unavailable for ordering.";
  return result.message ?? "This selection cannot be ordered. Review it and try again.";
}

function OrderingForm({ details }) {
  const { t, locale, count } = useLanguage();

  const navigate = useNavigate();
  const serviceId = details.service.id;
  const [selection, setSelection] = useState(() => ({
    packageId: details.packages[0]?.id ?? "",
    extraIds: [],
  }));
  const selectionKey = `${selection.packageId}|${selection.extraIds.join(",")}`;
  const [quoted, setQuoted] = useState({ key: null, result: null });
  const [confirming, setConfirming] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const heading = useRef(null);
  const keepButton = useRef(null);
  useEffect(() => {
    heading.current?.focus();
  }, []);
  // The server prices every selection; the browser never sends or trusts totals.
  useEffect(() => {
    let current = true;
    quoteService(serviceId, selection).then((result) => {
      if (current) setQuoted({ key: selectionKey, result });
    });
    return () => {
      current = false;
    };
    // selectionKey captures every field of selection.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serviceId, selectionKey]);
  const pending = quoted.key !== selectionKey;
  const quote = !pending && quoted.result?.ok ? quoted.result.data : null;
  const quoteError =
    !pending && quoted.result && !quoted.result.ok
      ? orderFailureMessage(quoted.result)
      : "";
  function close() {
    if (submitting) return;
    setConfirming(null);
    setError("");
  }
  function review(event) {
    event.preventDefault();
    setError("");
    // One key per confirmation: a retry of the same order cannot create a second one.
    if (quote) setConfirming({ quote, selection, idempotencyKey: newIdempotencyKey() });
  }
  async function confirm() {
    if (!confirming || submitting) return;
    setSubmitting(true);
    setError("");
    const result = await orderService(
      serviceId,
      confirming.selection,
      confirming.idempotencyKey,
    );
    setSubmitting(false);
    if (!result.ok) {
      setError(orderFailureMessage(result));
      return;
    }
    navigate(`/payments/${encodeURIComponent(result.data.id)}`, { replace: true });
  }
  return (
    <main className="project-create service-order">
      <section className="project-create__hero">
        <div className="project-create__container">
          <div className="project-create__hero-links">
            <Link to={`/services/${serviceId}`}>
              {t("Back to service")}
            </Link>
            <Link to="/services">{t("Catalogue")}</Link>
          </div>
          <p className="project-create__eyebrow">
            {t("DEFINE YOUR NEXT COLLABORATION")}
          </p>
          <h1 ref={heading} tabIndex={-1}>
            {t("Choose your scope.")}
            <br />
            <em>{t("See the full picture.")}</em>
          </h1>
          <p>{details.service.title}</p>
        </div>
      </section>
      <div className="project-create__container service-order__body">
        <p className="service-order__disclosure">
          {t(
            "Placing an order creates it awaiting payment. You pay on the next page in sandbox mode: no real card is charged and no real money moves.",
          )}
        </p>
        <form onSubmit={review} className="service-order__layout">
          <div className="service-order__options">
            <section className="project-create__panel service-order__panel">
              <h2>{t("Choose a package")}</h2>
              <RadioGroup
                label={t("Service package")}
                name="service-package"
                value={selection.packageId}
                onChange={(event) => {
                  setSelection((current) => ({
                    ...current,
                    packageId: event.target.value,
                  }));
                  setError("");
                }}
                options={details.packages.map((pack) => ({
                  value: pack.id,
                  label: `${pack.name} — ${formatEGP(pack.priceEGP, locale)} · ${count("day", pack.deliveryDays)}`,
                }))}
              />
              {details.packages.map((pack) => (
                <div className="service-order__scope" key={pack.id}>
                  <h3>{pack.name}</h3>
                  <p>{pack.description}</p>
                  <ul>
                    {pack.includedFeatures.map((feature) => (
                      <li key={feature}>{feature}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </section>
            <section className="project-create__panel service-order__panel">
              <h2>{t("Optional extras")}</h2>
              <p>
                {t(
                  "Choose only the additions you need. Each extra adds its listed amount and days once.",
                )}
              </p>
              {details.extras.length ? (
                details.extras.map((extra) => (
                  <div className="service-order__scope" key={extra.id}>
                    <Checkbox
                      label={t("{value0} — +{value1} · +{value2} days", {
                        value0: extra.title,
                        value1: formatEGP(extra.additionalPriceEGP, locale),
                        value2: extra.additionalDays,
                      })}
                      checked={selection.extraIds.includes(extra.id)}
                      onChange={(event) => {
                        setSelection((current) => ({
                          ...current,
                          extraIds: event.target.checked
                            ? [...current.extraIds, extra.id]
                            : current.extraIds.filter((id) => id !== extra.id),
                        }));
                        setError("");
                      }}
                    />
                    <p>{extra.description}</p>
                  </div>
                ))
              ) : (
                <p>{t("No optional extras for this service.")}</p>
              )}
            </section>
          </div>
          <aside
            className="project-create__panel service-order__panel service-order__summary"
            aria-label={t("Your service order estimate")}
            aria-busy={pending}
          >
            <p className="project-create__eyebrow">
              {t("YOUR ORDER, AT A GLANCE")}
            </p>
            <h2>{t("Scope & estimate")}</h2>
            {pending ? (
              <LoadingState message={t("Calculating your total…")} />
            ) : quote ? (
              <>
                <dl>
                  <div>
                    <dt>{t("Package")}</dt>
                    <dd>{quote.package.name}</dd>
                  </div>
                  <div>
                    <dt>{t("Package price")}</dt>
                    <dd>{formatEGP(quote.package.priceEGP, locale)}</dd>
                  </div>
                  {quote.extras.map((extra) => (
                    <div key={extra.id}>
                      <dt>{extra.title}</dt>
                      <dd>+{formatEGP(extra.additionalPriceEGP, locale)}</dd>
                    </div>
                  ))}
                  <div className="service-order__total">
                    <dt>{t("Agreed total")}</dt>
                    <dd>{formatEGP(quote.totalEGP, locale)}</dd>
                  </div>
                  <div>
                    <dt>{t("Combined delivery estimate")}</dt>
                    <dd>
                      {quote.deliveryDays} {t("days")}
                    </dd>
                  </div>
                </dl>
                <p role="status" aria-atomic="true" className="sr-only">
                  {t("Estimated total")} {formatEGP(quote.totalEGP, locale)},{" "}
                  {quote.deliveryDays} {t("days.")}
                </p>
              </>
            ) : (
              <p role="alert">{t(quoteError)}</p>
            )}
            <p>
              {t(
                "Creating the order does not start delivery. The student starts after the first payment is held in escrow.",
              )}
            </p>
            {error && !confirming && (
              <p role="alert" className="project-create__alert">
                {t(error)}
              </p>
            )}
            <Button type="submit" disabled={!quote}>
              {t("Review order")}
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                setSelection({
                  packageId: details.packages[0]?.id ?? "",
                  extraIds: [],
                });
                setError("");
              }}
            >
              {t("Reset selection")}
            </Button>
          </aside>
        </form>
      </div>
      <Modal
        open={!!confirming}
        onClose={close}
        initialFocusRef={keepButton}
        title={t("Place this service order?")}
        description={t(
          "Confirmation creates one order awaiting payment. You pay for it on the next page.",
        )}
        actions={
          <>
            <Button
              variant="outline"
              ref={keepButton}
              onClick={close}
              disabled={submitting}
            >
              {t("Keep editing selection")}
            </Button>
            <Button onClick={confirm} disabled={submitting}>
              {submitting ? t("Placing order…") : t("Place order")}
            </Button>
          </>
        }
      >
        {confirming && (
          <div className="service-order__confirmation">
            <h3>{details.service.title}</h3>
            <p>{confirming.quote.package.name}</p>
            <p>{confirming.quote.package.description}</p>
            <p>
              {formatEGP(confirming.quote.totalEGP, locale)} ·{" "}
              {confirming.quote.deliveryDays} {t("days estimated")}
            </p>
            <p>
              {confirming.quote.extras.length} {t("extras selected")}
            </p>
            <ul>
              {confirming.quote.extras.map((extra) => (
                <li key={extra.id}>
                  {extra.title} — +{formatEGP(extra.additionalPriceEGP, locale)}
                  , +{extra.additionalDays} {t("days")}
                </li>
              ))}
            </ul>
          </div>
        )}
        {error && (
          <p className="project-create__alert" role="alert">
            {t(error)}
          </p>
        )}
      </Modal>
    </main>
  );
}

function Recovery({ title, message, children }) {
  const { t } = useLanguage();
  return (
    <main className="project-create">
      <div className="project-create__container service-order__recovery">
        <h1>{t(title)}</h1>
        {message && <p>{t(message)}</p>}
        {children}
        <Link to="/services">{t("Browse services")}</Link>
      </div>
    </main>
  );
}

export default function ServiceOrder({ data: suppliedData }) {
  const { t } = useLanguage();
  const { serviceId } = useParams();
  const { session } = useAuth();
  const isClient =
    session.status === "authenticated" && session.user.role === ROLES.CLIENT;
  const remote = useRemoteServiceData(
    suppliedData,
    () => loadServiceDetails(serviceId),
    serviceId,
  );
  if (!isClient)
    return (
      <Recovery
        title="Service ordering unavailable"
        message="Sign in with a client account to order a service."
      />
    );
  if (remote.state === "loading")
    return (
      <Recovery title="Service ordering">
        <LoadingState message={t("Loading service details…")} />
      </Recovery>
    );
  if (remote.state === "error" && remote.reason !== "not_found")
    return (
      <Recovery title="Service ordering">
        <ErrorState
          title={t("Service details could not be displayed")}
          onRetry={remote.retry}
        />
      </Recovery>
    );
  const details = remote.data && publicServiceDetails(serviceId, remote.data);
  if (!details || !details.packages.length)
    return (
      <Recovery
        title="Service ordering unavailable"
        message="This service or its packages are unavailable for ordering."
      />
    );
  if (details.service.studentId === session.user.id)
    return (
      <Recovery
        title="Service ordering unavailable"
        message="You cannot order your own service."
      />
    );
  return (
    <OrderingForm key={`${session.user.id}:${serviceId}`} details={details} />
  );
}
