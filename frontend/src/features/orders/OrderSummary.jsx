import { useLanguage } from "../../i18n/LanguageContext.js";
import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useAuth } from "../../hooks/useAuth.js";
import { orderListAllowed } from "./orderListModel.js";
import {
  apiOrderStatusLabels,
  counterpartName,
  orderTitle,
} from "./orderApiModel.js";
import { getOrder, getOrderWork } from "../../api/ordersApi.js";
import OrderWork from "./OrderWork.jsx";
import RemoteOrderCollaboration from "../communication/RemoteOrderCollaboration.jsx";
import { formatEGP } from "../../utils/formatEGP.js";
import LoadingState from "../../components/feedback/LoadingState.jsx";
import ErrorState from "../../components/feedback/ErrorState.jsx";
import "../projects/project-create.css";
import "../services/service-order.css";
import "./order-work.css";

/** Loads the order and its work together; reload() refreshes both after an action. */
function useOrder(orderId, supplied) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState({ key: null, state: "loading" });
  const key = `${orderId}#${attempt}`;
  useEffect(() => {
    if (supplied) return undefined;
    let current = true;
    Promise.all([getOrder(orderId), getOrderWork(orderId)]).then(([order, work]) => {
      if (!current) return;
      if (!order.ok) setResult({ key, state: "error", reason: order.reason });
      else if (!work.ok) setResult({ key, state: "error", reason: work.reason });
      else setResult({ key, state: "ready", order: order.order, work });
    });
    return () => {
      current = false;
    };
  }, [orderId, key, supplied]);
  const reload = () => setAttempt((value) => value + 1);
  if (supplied) return { state: "ready", ...supplied, reload };
  if (result.key === key) return { ...result, reload };
  // A reload keeps the current order on screen until the new answer arrives.
  if (result.state === "ready" && result.key?.startsWith(`${orderId}#`)) return { ...result, reload };
  return { state: "loading", reload };
}

function Recovery({ title, children }) {
  const { t } = useLanguage();
  return (
    <main className="project-create">
      <div className="project-create__container service-order__recovery">
        <h1 tabIndex={-1}>{t(title)}</h1>
        {children}
      </div>
    </main>
  );
}

function ServiceTerms({ terms }) {
  const { t, locale } = useLanguage();
  if (!terms.package)
    return <p>{t("The saved package terms for this order are unavailable.")}</p>;
  return (
    <div className="service-order__scope">
      <h3>
        {t("Saved package terms:")} {terms.package.name}
      </h3>
      <p>{terms.package.description}</p>
      <p>
        {t("Package price:")} {formatEGP(terms.package.priceEGP, locale)}
      </p>
      <ul>
        {(terms.package.includedFeatures ?? []).map((feature) => (
          <li key={feature}>{feature}</li>
        ))}
      </ul>
      <h3>{t("Saved extras")}</h3>
      {terms.extras?.length ? (
        <ul>
          {terms.extras.map((extra) => (
            <li key={extra.id}>
              {extra.title} — +{formatEGP(extra.additionalPriceEGP, locale)}, +
              {extra.additionalDays} {t("days")}
              <p>{extra.description}</p>
            </li>
          ))}
        </ul>
      ) : (
        <p>{t("No extras selected.")}</p>
      )}
      <p>
        {t(
          "These terms were copied at confirmation; later listing changes do not rewrite them.",
        )}
      </p>
    </div>
  );
}

function ProjectTerms({ terms }) {
  const { t, locale } = useLanguage();
  if (!terms.project)
    return <p>{t("The saved project terms for this order are unavailable.")}</p>;
  return (
    <div className="service-order__scope">
      <h3>{t("Agreed brief")}</h3>
      <p>{terms.project.description}</p>
      {terms.project.scope && <p>{terms.project.scope}</p>}
      {terms.project.deliverables?.length > 0 && (
        <ul>
          {terms.project.deliverables.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      )}
      {terms.proposal && (
        <p>
          {t("Accepted proposal:")} {formatEGP(terms.proposal.priceEGP, locale)} ·{" "}
          {terms.proposal.deliveryDays} {t("days")}
        </p>
      )}
      <p>
        {t(
          "These terms were copied when the proposal was accepted; later brief changes do not rewrite them.",
        )}
      </p>
    </div>
  );
}

export default function OrderSummary({ data }) {
  const { t, locale } = useLanguage();
  const { orderId } = useParams();
  const { session } = useAuth();
  const role = session.user?.role;
  const allowed = orderListAllowed(session, role);
  const loaded = useOrder(orderId, data);
  const heading = useRef(null);
  useEffect(() => {
    heading.current?.focus();
  }, [orderId, loaded.state]);
  if (!allowed)
    return (
      <Recovery title="Order unavailable">
        <p>{t("Sign in as the client or student of this order to see it.")}</p>
      </Recovery>
    );
  if (loaded.state === "loading")
    return (
      <Recovery title="Order">
        <LoadingState message={t("Loading order…")} />
      </Recovery>
    );
  // Missing and foreign orders are the same 404, so nobody learns another order exists.
  if (loaded.state === "error" && ["not_found", "forbidden"].includes(loaded.reason))
    return (
      <Recovery title="Order unavailable">
        <p>{t("This order is unavailable or you are not one of its participants.")}</p>
        <Link to={`/${role}/orders`}>{t("My orders")}</Link>
      </Recovery>
    );
  if (loaded.state === "error")
    return (
      <Recovery title="Order">
        <ErrorState title={t("This order could not be loaded")} onRetry={loaded.reload} />
      </Recovery>
    );
  const { order, work } = loaded;
  const isProject = order.source === "project";
  return (
    <main className="project-create service-order">
      <section className="project-create__hero">
        <div className="project-create__container">
          <div className="project-create__hero-links">
            <Link to={`/${role}/orders`}>{t("My orders")}</Link>
            <Link to="/payments">{t("Payments & escrow")}</Link>
          </div>
          <p className="project-create__eyebrow">
            {isProject ? t("FROM PROPOSAL TO PROJECT") : t("A CLEAR SCOPE. A NEW COLLABORATION.")}
          </p>
          <h1 ref={heading} tabIndex={-1}>
            {t(orderTitle(order))}
          </h1>
          <p>{isProject ? t("Project order") : t("Service order")}</p>
        </div>
      </section>
      <div className="project-create__container service-order__body">
        <section className="project-create__panel service-order__panel" aria-labelledby="order-status">
          <p className="project-create__eyebrow">{t("ORDER STATUS")}</p>
          <h2 id="order-status">{t(apiOrderStatusLabels[order.status] ?? "Status unavailable")}</h2>
          <dl className="project-create__facts">
            <div>
              <dt>{t("Agreed amount")}</dt>
              <dd>{formatEGP(order.agreedAmountEGP, locale)}</dd>
            </div>
            <div>
              <dt>{role === "client" ? t("Student") : t("Client")}</dt>
              <dd>{t(counterpartName(order, role))}</dd>
            </div>
            {order.deliveryDays && (
              <div>
                <dt>{t("Agreed delivery estimate")}</dt>
                <dd>
                  {order.deliveryDays} {t("days")}
                  {order.status === "awaiting_payment" ? t("; work has not started") : ""}
                </dd>
              </div>
            )}
            {order.packageName && (
              <div>
                <dt>{t("Package")}</dt>
                <dd>{order.packageName}</dd>
              </div>
            )}
            <div>
              <dt>{t("Order reference")}</dt>
              <dd className="break-all">{order.id}</dd>
            </div>
          </dl>
          {isProject ? <ProjectTerms terms={order.terms} /> : <ServiceTerms terms={order.terms} />}
          <div className="project-create__success-links">
            <Link to={`/payments/${encodeURIComponent(order.id)}`}>
              {role === "client" && order.status === "awaiting_payment"
                ? t("Pay the first 50% (sandbox)")
                : t("Payment and escrow for this order")}
            </Link>
            {order.sourceId && (
              <Link to={isProject ? `/projects/${order.sourceId}` : `/services/${order.sourceId}`}>
                {isProject ? t("View project brief") : t("View current service listing")}
              </Link>
            )}
          </div>
        </section>
        <OrderWork order={order} role={role} work={work} onChanged={loaded.reload} />
        {/* Requirements, private messages with attachments, delivery history and progress
            (communication module). The delivery actions above stay with the order page. */}
        <RemoteOrderCollaboration
          key={`${order.id}:${session.user.id}:${order.status}`}
          order={order}
          session={session}
        />
      </div>
    </main>
  );
}
