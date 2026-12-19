import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ShieldCheck } from "lucide-react";
import Badge from "../../components/ui/Badge.jsx";
import Card from "../../components/ui/Card.jsx";
import Select from "../../components/ui/Select.jsx";
import Pagination from "../../components/ui/Pagination.jsx";
import EmptyState from "../../components/feedback/EmptyState.jsx";
import ErrorState from "../../components/feedback/ErrorState.jsx";
import LoadingState from "../../components/feedback/LoadingState.jsx";
import { useAuth } from "../../hooks/useAuth.js";
import { useLanguage } from "../../i18n/LanguageContext.js";
import { ROLES } from "../auth/session.js";
import { formatEGP } from "../../utils/formatEGP.js";
import { getClientPaymentTotals, getEarnings, listMyEscrows } from "../../api/paymentsApi.js";
import { escrowStatusLabels, escrowStatusVariants } from "../escrow/escrowModel.js";
import { FILTER_OPTIONS, PAGE_SIZE, summaryCards } from "./paymentsModel.js";
import "./payments.css";

/** Dedicated Payments & Escrow page for clients and freelancers (sandbox). */
export default function PaymentsPage() {
  const { t } = useLanguage();
  const { session } = useAuth();
  const allowed =
    session.status === "authenticated" && [ROLES.CLIENT, ROLES.STUDENT].includes(session.user.role);
  if (!allowed)
    return (
      <main className="payments-main" id="payments-main" tabIndex={-1}>
        <Card>
          <h1>{t("Payments & escrow")}</h1>
          <p>{t("Sign in as a client or freelancer to see your payments.")}</p>
        </Card>
      </main>
    );
  return <PaymentsContent role={session.user.role} />;
}

function PaymentsContent({ role }) {
  const { t, locale } = useLanguage();
  const money = (amount) => formatEGP(amount, locale);
  const isClient = role === ROLES.CLIENT;
  const headingRef = useRef(null);
  const [query, setQuery] = useState({ status: "", page: 1, attempt: 0 });
  const [list, setList] = useState({ phase: "loading" });
  const [totals, setTotals] = useState({ phase: "loading" });

  useEffect(() => {
    let current = true;
    const params = { page: query.page, pageSize: PAGE_SIZE, ...(query.status ? { status: query.status } : {}) };
    listMyEscrows(params).then((result) => {
      if (current) setList(result.ok ? { phase: "ready", rows: result.rows, meta: result.meta } : { phase: "error", reason: result.reason });
    });
    return () => {
      current = false;
    };
  }, [query]);

  useEffect(() => {
    let current = true;
    const load = isClient ? getClientPaymentTotals() : getEarnings();
    load.then((result) => {
      if (current) setTotals(result.ok ? { phase: "ready", data: isClient ? result.totals : result.data } : { phase: "error" });
    });
    return () => {
      current = false;
    };
  }, [isClient, query.attempt]);

  const change = (patch) => {
    setList({ phase: "loading" });
    setQuery((q) => ({ ...q, ...patch }));
  };
  const retry = () => {
    setList({ phase: "loading" });
    setTotals({ phase: "loading" });
    setQuery((q) => ({ ...q, attempt: q.attempt + 1 }));
  };
  const cards = totals.phase === "ready" ? summaryCards(role, totals.data) : [];

  return (
    <main className="payments-main" id="payments-main">
      <header className="payments-title">
        <h1 tabIndex={-1} ref={headingRef}>{t("Payments & escrow")}</h1>
        <p className="payments-simulated">
          <ShieldCheck size={16} aria-hidden="true" />
          {t("Sandbox payments. No real card is charged and no real money moves.")}
        </p>
        <p>
          {isClient
            ? t("Pay half of each order up front; the rest is paid when you accept the delivery.")
            : t("See what is held for you, what is waiting for release and what you were paid after the platform fee.")}
        </p>
      </header>

      <section aria-labelledby="payments-summary-title" className="payments-summary">
        <h2 id="payments-summary-title">{t("Summary")}</h2>
        {totals.phase === "loading" && <LoadingState message={t("Loading summary…")} />}
        {totals.phase === "error" && <p role="status">{t("The summary could not be loaded.")}</p>}
        {totals.phase === "ready" && (
          <dl className="payments-cards">
            {cards.map((card) => (
              <Card as="div" key={card.label}>
                <dt>{t(card.label)}</dt>
                <dd>{money(card.value ?? 0)}</dd>
              </Card>
            ))}
          </dl>
        )}
      </section>

      <section aria-labelledby="payments-list-title" className="payments-list">
        <div className="payments-list-head">
          <h2 id="payments-list-title">{t("Orders and their escrow")}</h2>
          <Select
            label={t("Show")}
            value={query.status}
            onChange={(event) => change({ status: event.target.value, page: 1 })}
          >
            {FILTER_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>{t(option.label)}</option>
            ))}
          </Select>
        </div>

        {list.phase === "loading" && <LoadingState message={t("Loading payments…")} />}
        {list.phase === "error" && (
          <ErrorState
            announce
            title={list.reason === "unauthorized" ? t("Sign in again to see your payments") : t("Payments could not be loaded")}
            description={list.reason === "unauthorized" ? t("Your session has ended.") : t("Please try again.")}
            onRetry={list.reason === "unavailable" ? retry : undefined}
            retryLabel={t("Try again")}
          />
        )}
        {list.phase === "ready" && list.rows.length === 0 && (
          <EmptyState
            title={query.status ? t("No payments match this filter") : t("No payments yet")}
            description={
              query.status
                ? t("Try another status.")
                : isClient
                  ? t("When you order a service or accept a proposal, its payments appear here.")
                  : t("When a client orders from you, the payment and its escrow appear here.")
            }
            actionLabel={query.status ? t("Show all payments") : undefined}
            onAction={query.status ? () => change({ status: "", page: 1 }) : undefined}
          />
        )}
        {list.phase === "ready" && list.rows.length > 0 && (
          <>
            <ul className="payments-rows">
              {list.rows.map((row) => (
                <li key={row.orderId}>
                  <Card as="div" className="payments-row">
                    <div className="payments-row-main">
                      <Link to={`/payments/${row.orderId}`} className="payments-row-title">
                        {row.title || t("Order")}
                      </Link>
                      <small>
                        {row.counterpartyName ? `${isClient ? t("Freelancer") : t("Client")}: ${row.counterpartyName}` : ""}
                      </small>
                    </div>
                    <Badge variant={escrowStatusVariants[row.escrowStatus]}>{t(escrowStatusLabels[row.escrowStatus])}</Badge>
                    <dl className="payments-row-amounts">
                      <div><dt>{t("Agreed price")}</dt><dd>{money(row.totalEGP)}</dd></div>
                      <div><dt>{t("Held in escrow")}</dt><dd>{money(row.heldEGP)}</dd></div>
                      {isClient ? (
                        <div>
                          <dt>{row.nextPayment ? t("Next payment") : t("Still to pay")}</dt>
                          <dd>{money(row.nextPayment ? row.nextPayment.amountEGP : row.remainingEGP)}</dd>
                        </div>
                      ) : (
                        <div><dt>{t("Your payout after fee")}</dt><dd>{money(row.payoutEGP)}</dd></div>
                      )}
                    </dl>
                    <Link to={isClient && row.nextPayment ? `/payments/${row.orderId}/checkout` : `/payments/${row.orderId}`} className="payments-row-link">
                      {isClient && row.nextPayment ? t("Review and pay") : t("View details")}
                    </Link>
                  </Card>
                </li>
              ))}
            </ul>
            <Pagination
              page={list.meta.page}
              pageCount={list.meta.totalPages}
              onPageChange={(page) => change({ page })}
              label={t("Payments pages")}
            />
          </>
        )}
      </section>
    </main>
  );
}
