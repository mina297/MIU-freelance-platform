import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Check, CircleSlash, Clock3, ShieldCheck } from "lucide-react";
import Badge from "../../components/ui/Badge.jsx";
import Card from "../../components/ui/Card.jsx";
import ErrorState from "../../components/feedback/ErrorState.jsx";
import LoadingState from "../../components/feedback/LoadingState.jsx";
import { useAuth } from "../../hooks/useAuth.js";
import { useLanguage } from "../../i18n/LanguageContext.js";
import { ROLES } from "../auth/session.js";
import { formatEGP } from "../../utils/formatEGP.js";
import { getEscrow } from "../../api/paymentsApi.js";
import { escrowStatusLabels, escrowStatusVariants, escrowSteps } from "../escrow/escrowModel.js";
import { CancelAction, DisputeAction, PayPanel } from "./PaymentActions.jsx";
import { EVENT_LABELS, PAYMENT_STATUS_LABELS, actionErrorMessage } from "./paymentsModel.js";
import "./payments.css";

const STEP_COPY = {
  initial: ["First 50% funded", "Half of the agreed price is held in escrow when work starts."],
  work: ["Work and delivery", "The freelancer delivers and the client reviews."],
  final: ["Final 50% paid", "The second half is paid when the client accepts the delivery."],
  release: ["Released to the freelancer", "Escrow is released minus the platform fee."],
};
const STEP_STATE = { done: "Done", current: "In progress", upcoming: "Not started", blocked: "Stopped" };
const STEP_ICON = { done: Check, current: Clock3, upcoming: Clock3, blocked: CircleSlash };

export default function PaymentDetailPage() {
  const { t } = useLanguage();
  const { session } = useAuth();
  const { orderId } = useParams();
  const allowed =
    session.status === "authenticated" && [ROLES.CLIENT, ROLES.STUDENT].includes(session.user.role);
  if (!allowed)
    return (
      <main className="payments-main" id="payments-main" tabIndex={-1}>
        <Card>
          <h1>{t("Payments & escrow")}</h1>
          <p>{t("Only the client and the freelancer of an order can view its payments.")}</p>
        </Card>
      </main>
    );
  return <DetailContent key={orderId} orderId={orderId} role={session.user.role} />;
}

function DetailContent({ orderId, role }) {
  const { t, locale } = useLanguage();
  const money = (amount) => formatEGP(amount, locale);
  const isClient = role === ROLES.CLIENT;
  const [state, setState] = useState({ phase: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [notice, setNotice] = useState(null);
  const headingRef = useRef(null);

  useEffect(() => {
    let current = true;
    getEscrow(orderId).then((result) => {
      if (current)
        setState(result.ok ? { phase: "ready", escrow: result.escrow } : { phase: "error", reason: result.reason });
    });
    return () => {
      current = false;
    };
  }, [orderId, attempt]);
  useEffect(() => {
    if (state.phase !== "loading") headingRef.current?.focus();
  }, [state.phase]);

  const refresh = () => setAttempt((n) => n + 1);
  const retry = () => {
    setState({ phase: "loading" });
    refresh();
  };
  // After an action the page re-reads the order so amounts and buttons come from the server.
  const afterAction = (message) => (result) => {
    setNotice(result.ok ? message : { kind: "error", text: t(actionErrorMessage(result)) });
    refresh();
  };

  return (
    <main className="payments-main" id="payments-main">
      <Link className="payments-back" to="/payments">
        <ArrowLeft size={16} aria-hidden="true" />
        {t("Back to payments")}
      </Link>
      <header className="payments-title">
        <h1 tabIndex={-1} ref={headingRef}>{t("Order payment & escrow")}</h1>
        <p className="payments-simulated">
          <ShieldCheck size={16} aria-hidden="true" />
          {t("Sandbox payments. No real card is charged and no real money moves.")}
        </p>
      </header>

      {state.phase === "loading" && <LoadingState message={t("Loading escrow…")} />}
      {state.phase === "error" && (
        <ErrorState
          announce
          title={
            ["not_found", "forbidden"].includes(state.reason)
              ? t("Escrow unavailable")
              : state.reason === "unauthorized"
                ? t("Sign in again to view this escrow")
                : t("Escrow could not be loaded")
          }
          description={
            ["not_found", "forbidden"].includes(state.reason)
              ? t("This order does not exist or is not available to your account.")
              : state.reason === "unauthorized"
                ? t("Your session has ended or does not have access to this order.")
                : t("Please try again.")
          }
          onRetry={state.reason === "unavailable" ? retry : undefined}
          retryLabel={t("Try again")}
        />
      )}
      {state.phase === "ready" && (
        <Details
          escrow={state.escrow}
          isClient={isClient}
          money={money}
          notice={notice}
          onPaid={afterAction(null)}
          onCancelled={afterAction({ kind: "success", text: t("The order was cancelled.") })}
          onDisputed={afterAction({ kind: "success", text: t("The dispute was sent to Finance. Funds stay held until it is decided.") })}
        />
      )}
    </main>
  );
}

function Details({ escrow, isClient, money, notice, onPaid, onCancelled, onDisputed }) {
  const { t, locale } = useLanguage();
  const status = escrow.escrowStatus;
  const steps = escrowSteps(escrow);
  const rows = [
    [t("Agreed price"), money(escrow.totalEGP)],
    [t("Held in escrow"), money(escrow.heldEGP)],
    [t("Still to pay"), money(escrow.remainingEGP)],
    [t("Platform fee ({percent}%)", { percent: escrow.platformFeePercent }), money(escrow.platformFeeEGP)],
    [t("Freelancer payout after fee"), money(escrow.studentPayoutEGP)],
    ...(escrow.refundedEGP > 0 ? [[t("Refunded to the client"), money(escrow.refundedEGP)]] : []),
  ];
  return (
    <>
      {notice && <p role="status" className={`payments-message is-${notice.kind}`}>{notice.text}</p>}

      <Card as="section" className="payments-summary-card" aria-labelledby="payments-detail-summary">
        <div className="payments-card-head">
          <h2 id="payments-detail-summary">{t("Escrow summary")}</h2>
          <Badge variant={escrowStatusVariants[status]}>{t(escrowStatusLabels[status])}</Badge>
        </div>
        <dl className="payments-amounts">
          {rows.map(([label, value]) => (
            <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
          ))}
        </dl>
        <small>{t("Amounts are in EGP. The platform fee is deducted from the freelancer's payout, not added to the client's price.")}</small>
        {escrow.dispute && (
          <p className="payments-note" role="status">
            {t("In dispute: {reason}", { reason: escrow.dispute.reason })}
          </p>
        )}
        {(escrow.actions.canCancel || escrow.actions.canDispute) && (
          <div className="payments-actions">
            {isClient && escrow.actions.canCancel && <CancelAction escrow={escrow} onDone={onCancelled} />}
            {escrow.actions.canDispute && <DisputeAction escrow={escrow} onDone={onDisputed} />}
          </div>
        )}
      </Card>

      {isClient && escrow.nextPayment && <PayPanel escrow={escrow} onDone={onPaid} />}

      <Card as="section" aria-labelledby="payments-steps-title">
        <h2 id="payments-steps-title">{t("Where the money is")}</h2>
        <ol className="payments-steps">
          {steps.map((step) => {
            const Icon = STEP_ICON[step.state];
            const [title, hint] = STEP_COPY[step.id];
            return (
              <li key={step.id} className={`is-${step.state}`} aria-current={step.state === "current" ? "step" : undefined}>
                <Icon size={18} aria-hidden="true" />
                <div>
                  <b>{t(title)}</b>
                  <small>{t(hint)}</small>
                  <span className="payments-step-state">{t(STEP_STATE[step.state])}</span>
                </div>
              </li>
            );
          })}
        </ol>
      </Card>

      {(escrow.payments.length > 0 || escrow.events.length > 0) && (
        <Card as="section" aria-labelledby="payments-history-title">
          <h2 id="payments-history-title">{t("History")}</h2>
          <ul className="payments-history">
            {escrow.payments.map((payment) => (
              <li key={payment.id}>
                <span>{t(payment.installment === 1 ? "First 50%" : "Final 50%")}: {t(PAYMENT_STATUS_LABELS[payment.status] ?? payment.status)}</span>
                <b>{money(payment.amountEGP)}</b>
                <time dateTime={payment.createdAt}>{formatDate(payment.createdAt, locale)}</time>
              </li>
            ))}
            {escrow.events.map((event, index) => (
              <li key={`${event.type}-${index}`}>
                <span>{t(EVENT_LABELS[event.type] ?? event.type)}{event.note ? ` — ${event.note}` : ""}</span>
                <b>{money(event.amountEGP)}</b>
                <time dateTime={event.createdAt}>{formatDate(event.createdAt, locale)}</time>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}

function formatDate(value, locale) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleDateString(locale === "ar-EG" ? "ar-EG" : "en-GB", { dateStyle: "medium" });
}
