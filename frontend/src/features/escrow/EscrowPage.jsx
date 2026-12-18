import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Check, CircleSlash, Clock3, ShieldCheck } from "lucide-react";
import Badge from "../../components/ui/Badge.jsx";
import Card from "../../components/ui/Card.jsx";
import Button from "../../components/ui/Button.jsx";
import ErrorState from "../../components/feedback/ErrorState.jsx";
import LoadingState from "../../components/feedback/LoadingState.jsx";
import { useAuth } from "../../hooks/useAuth.js";
import { useLanguage } from "../../i18n/LanguageContext.js";
import { ROLES } from "../auth/session.js";
import { formatEGP } from "../../utils/formatEGP.js";
import { getEscrow } from "../../api/paymentsApi.js";
import { escrowStatusLabels, escrowStatusVariants, escrowSteps } from "./escrowModel.js";
import "./escrow.css";

const STEP_COPY = {
  initial: ["Initial 50% funded", "Half of the agreed price is held in escrow when work starts."],
  work: ["Work and delivery", "The freelancer delivers and the client reviews."],
  final: ["Final 50% paid", "The second half is paid when the client accepts the delivery."],
  release: ["Released to the freelancer", "Escrow is released minus the platform fee."],
};
const STEP_ICON = { done: Check, current: Clock3, upcoming: Clock3, blocked: CircleSlash };

export default function EscrowPage() {
  const { t } = useLanguage();
  const { session } = useAuth();
  const { orderId } = useParams();
  const allowed =
    session.status === "authenticated" &&
    [ROLES.CLIENT, ROLES.STUDENT].includes(session.user.role);

  return (
    <div className="escrow-page">
      {allowed ? (
        <EscrowContent key={orderId} orderId={orderId} role={session.user.role} />
      ) : (
        <main className="escrow-gate" id="escrow-main" tabIndex={-1}>
          <Card>
            <h1>{t("Escrow")}</h1>
            <p>
              {session.status === "authenticated"
                ? t("Only the client and the freelancer of an order can view its escrow.")
                : t("Sign in as the client or freelancer of this order to view its escrow.")}
            </p>
            {session.status !== "authenticated" && (
              <Link to="/login" state={{ from: `/escrow/${orderId ?? ""}` }}>
                {t("Sign in")}
              </Link>
            )}
          </Card>
        </main>
      )}
    </div>
  );
}

function EscrowContent({ orderId, role }) {
  const { t, locale } = useLanguage();
  const [state, setState] = useState({ phase: "loading" });
  const headingRef = useRef(null);
  const money = (amount) => formatEGP(amount, locale);

  const [attempt, setAttempt] = useState(0);
  // The first load starts in "loading" (the page remounts per order); a retry sets it
  // from the button handler, so the effect itself only reacts to the server's answer.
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
  const retry = () => {
    setState({ phase: "loading" });
    setAttempt((n) => n + 1);
  };
  useEffect(() => {
    if (state.phase !== "loading") headingRef.current?.focus();
  }, [state.phase]);

  const isClient = role === ROLES.CLIENT;
  const back = isClient ? "/client/payments" : "/student/dashboard";
  const backLabel = isClient ? t("Back to payments") : t("Back to dashboard");

  return (
    <main className="escrow-main" id="escrow-main">
      <Link className="escrow-back" to={back}>
        <ArrowLeft size={16} aria-hidden="true" />
        {backLabel}
      </Link>
      <header className="escrow-title">
        <h1 tabIndex={-1} ref={headingRef}>
          {t("Order escrow")}
        </h1>
        <p className="escrow-simulated">
          <ShieldCheck size={16} aria-hidden="true" />
          {t("Simulated escrow for demonstration. No real money is collected, held or released.")}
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
        <EscrowDetails escrow={state.escrow} isClient={isClient} money={money} />
      )}
    </main>
  );
}

function EscrowDetails({ escrow, isClient, money }) {
  const { t } = useLanguage();
  const status = escrow.escrowStatus;
  const steps = escrowSteps(escrow);
  const rows = [
    [t("Agreed price"), money(escrow.totalEGP)],
    escrow.dueNowEGP > 0
      ? [t("Due now (first 50%)"), money(escrow.dueNowEGP)]
      : [t("Held in escrow"), money(escrow.heldEGP)],
    [t("Still to pay"), money(escrow.remainingEGP)],
    [t("Platform fee ({percent}%)", { percent: escrow.platformFeePercent }), money(escrow.platformFeeEGP)],
    [t("Freelancer payout after fee"), money(escrow.studentPayoutEGP)],
  ];
  return (
    <>
      <Card as="section" className="escrow-summary" aria-labelledby="escrow-summary-title">
        <div className="escrow-summary-head">
          <h2 id="escrow-summary-title">{t("Escrow summary")}</h2>
          <Badge variant={escrowStatusVariants[status]}>{t(escrowStatusLabels[status])}</Badge>
        </div>
        <dl className="escrow-amounts">
          {rows.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        <small>{t("Amounts are in EGP. The platform fee is deducted from the freelancer's payout, not added to the client's price.")}</small>
        {status === "AWAITING_FUNDING" && isClient && (
          <Link className="escrow-action" to={`/checkout/${escrow.orderId}`}>
            <Button>{t("Go to checkout")}</Button>
          </Link>
        )}
      </Card>

      <Card as="section" aria-labelledby="escrow-steps-title">
        <h2 id="escrow-steps-title">{t("Where the money is")}</h2>
        <ol className="escrow-steps">
          {steps.map((step) => {
            const Icon = STEP_ICON[step.state];
            const [title, hint] = STEP_COPY[step.id];
            return (
              <li key={step.id} className={`is-${step.state}`} aria-current={step.state === "current" ? "step" : undefined}>
                <Icon size={18} aria-hidden="true" />
                <div>
                  <b>{t(title)}</b>
                  <small>{t(hint)}</small>
                  <span className="escrow-step-state">
                    {t(
                      { done: "Done", current: "In progress", upcoming: "Not started", blocked: "Stopped" }[step.state],
                    )}
                  </span>
                </div>
              </li>
            );
          })}
        </ol>
        {(status === "DISPUTED" || status === "REFUNDED") && (
          <p className="escrow-note" role="status">
            {status === "DISPUTED"
              ? t("This escrow is in dispute. Funds stay held until the case is decided.")
              : t("This escrow was refunded. No further payments are due.")}
          </p>
        )}
      </Card>
    </>
  );
}
