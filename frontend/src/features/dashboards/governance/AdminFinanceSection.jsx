import { useEffect, useState } from "react";
import { ReceiptText, ShieldCheck, Wallet } from "lucide-react";
import { useLanguage } from "../../../i18n/LanguageContext.js";
import { formatEGP } from "../../../utils/formatEGP.js";
import { DashboardStat } from "../shared/DashboardUi.jsx";
import { listAdminEscrows, resolveEscrow } from "../../../api/paymentsApi.js";
import { escrowStatusLabels } from "../../escrow/escrowModel.js";
import { AdminDialog, Badge, DataTable, Panel } from "./AdminUi.jsx";
import { ADMIN_ESCROW_FILTERS, financeCards } from "./adminFinanceModel.js";

const ICONS = [ReceiptText, Wallet, ShieldCheck, ReceiptText];
const PAGE_SIZE = 10;
const REASON_MIN = 10;
const REASON_MAX = 500;
const ERRORS = {
  forbidden: "Only the Super Admin can decide escrows.",
  unauthorized: "Your session has ended. Sign in again to continue.",
  conflict: "This escrow is no longer in dispute. The list was refreshed.",
  not_found: "This escrow no longer exists.",
  unavailable: "The payment service could not be reached. Nothing was changed. Please try again.",
};

/** Financial overview: sandbox ledger totals, every escrow and the Super Admin's dispute decisions. */
export default function AdminFinanceSection({ summaryState, onChanged }) {
  const { t, locale } = useLanguage();
  const money = (amount) => formatEGP(amount, locale);
  const [query, setQuery] = useState({ status: "", page: 1, attempt: 0 });
  const [list, setList] = useState({ phase: "loading" });
  const [deciding, setDeciding] = useState(null);
  const [decision, setDecision] = useState("RELEASE");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let current = true;
    const params = { page: query.page, pageSize: PAGE_SIZE, ...(query.status ? { status: query.status } : {}) };
    listAdminEscrows(params).then((result) => {
      if (current) setList(result.ok ? { phase: "ready", rows: result.rows, meta: result.meta } : { phase: "error", reason: result.reason });
    });
    return () => {
      current = false;
    };
  }, [query]);

  const change = (patch) => {
    setList({ phase: "loading" });
    setQuery((q) => ({ ...q, ...patch }));
  };
  const cards = summaryState.phase === "ready" ? financeCards(summaryState.summary.finance) : [];

  function open(row) {
    setDeciding(row);
    setDecision("RELEASE");
    setReason("");
    setError("");
  }
  async function submit(event) {
    event.preventDefault();
    const text = reason.trim();
    if (text.length < REASON_MIN || text.length > REASON_MAX) {
      setError(t("Give a reason of {min} to {max} characters.", { min: REASON_MIN, max: REASON_MAX }));
      return;
    }
    setBusy(true);
    setError("");
    const result = await resolveEscrow(deciding.orderId, { decision, reason: text });
    setBusy(false);
    if (!result.ok && result.reason === "unavailable") {
      setError(t(ERRORS.unavailable));
      return;
    }
    setDeciding(null);
    setNotice(
      result.ok
        ? decision === "RELEASE"
          ? t("Escrow released to the freelancer. The decision was recorded.")
          : t("Escrow refunded to the client. The decision was recorded.")
        : t(ERRORS[result.reason] ?? "The decision could not be recorded."),
    );
    change({});
    onChanged?.();
  }

  return (
    <>
      <div className="ac-heading">
        <div>
          <p className="ac-eyebrow">{t("MIU FREELANCE · GOVERNANCE")}</p>
          <h1>{t("Financial overview")}</h1>
          <p>{t("Sandbox payments and escrow. No real money moves.")}</p>
        </div>
      </div>
      {notice && (
        <p role="status" className="ac-notice">
          {notice}
        </p>
      )}
      {summaryState.phase === "loading" && <p className="ac-panel ac-empty" role="status">{t("Loading financial overview…")}</p>}
      {summaryState.phase === "error" && (
        <p className="ac-panel ac-empty" role="alert">
          {summaryState.reason === "forbidden" || summaryState.reason === "unauthorized"
            ? t("Sign in as the Super Admin to see the financial overview.")
            : t("The financial summary could not be loaded.")}
        </p>
      )}
      {cards.length > 0 && (
        <div className="ac-stats">
          {cards.map((card, index) => {
            const Icon = ICONS[index];
            return (
              <DashboardStat
                key={card.label}
                variant="admin"
                label={card.label}
                value={card.kind === "money" ? money(card.value) : card.value}
                caption={card.caption}
                icon={<Icon size={18} aria-hidden="true" />}
              />
            );
          })}
        </div>
      )}

      <Panel title="Escrows" subtitle="Every order's escrow. A disputed escrow stays frozen until you decide it.">
        <label>
          {t("Show")}{" "}
          <select value={query.status} onChange={(event) => change({ status: event.target.value, page: 1 })}>
            {ADMIN_ESCROW_FILTERS.map((option) => (
              <option key={option.value} value={option.value}>
                {t(option.label)}
              </option>
            ))}
          </select>
        </label>
        {list.phase === "loading" && <p className="ac-empty" role="status">{t("Loading escrows…")}</p>}
        {list.phase === "error" && (
          <p className="ac-empty" role="alert">
            {list.reason === "forbidden" || list.reason === "unauthorized"
              ? t("Sign in as the Super Admin to see escrows.")
              : t("Escrows could not be loaded. Please try again.")}{" "}
            {list.reason === "unavailable" && (
              <button type="button" onClick={() => change({ attempt: query.attempt + 1 })}>
                {t("Try again")}
              </button>
            )}
          </p>
        )}
        {list.phase === "ready" && (
          <>
            <DataTable
              rows={list.rows}
              empty="No escrows match this filter."
              columns={[
                { key: "orderId", label: "Order", render: (row) => row.orderId.slice(0, 8) },
                {
                  key: "status",
                  label: "Status",
                  render: (row) => <Badge>{t(escrowStatusLabels[row.status])}</Badge>,
                },
                { key: "totalEGP", label: "Agreed price", render: (row) => money(row.totalEGP) },
                { key: "heldEGP", label: "Held in escrow", render: (row) => money(row.heldEGP) },
                { key: "feeEGP", label: "Platform fee", render: (row) => money(row.feeEGP) },
                { key: "payoutEGP", label: "Freelancer payout", render: (row) => money(row.payoutEGP) },
                { key: "refundedEGP", label: "Refunded", render: (row) => money(row.refundedEGP) },
                {
                  key: "action",
                  label: "Decision",
                  render: (row) =>
                    row.status === "DISPUTED" ? (
                      <button type="button" onClick={() => open(row)}>
                        {t("Decide dispute")}
                      </button>
                    ) : (
                      "—"
                    ),
                },
              ]}
            />
            {list.meta.totalPages > 1 && (
              <nav className="ac-actions" aria-label={t("Escrow pages")}>
                <button type="button" disabled={list.meta.page <= 1} onClick={() => change({ page: list.meta.page - 1 })}>
                  {t("Previous page")}
                </button>
                <span>
                  {list.meta.page} / {list.meta.totalPages}
                </span>
                <button type="button" disabled={list.meta.page >= list.meta.totalPages} onClick={() => change({ page: list.meta.page + 1 })}>
                  {t("Next page")}
                </button>
              </nav>
            )}
          </>
        )}
      </Panel>

      {deciding && (
        <AdminDialog title={t("Decide dispute")} close={() => !busy && setDeciding(null)}>
          <form onSubmit={submit} aria-busy={busy}>
            <p>
              {t("Order")} {deciding.orderId.slice(0, 8)} · {t("Held in escrow")} {money(deciding.heldEGP)}
            </p>
            {deciding.disputeReason && (
              <p>
                {t("Reason given")}: {deciding.disputeReason}
              </p>
            )}
            <fieldset>
              <legend>{t("Decision")}</legend>
              <label>
                <input type="radio" name="decision" value="RELEASE" checked={decision === "RELEASE"} onChange={() => setDecision("RELEASE")} />{" "}
                {t("Release to the freelancer (minus the platform fee)")}
              </label>
              <label>
                <input type="radio" name="decision" value="REFUND" checked={decision === "REFUND"} onChange={() => setDecision("REFUND")} />{" "}
                {t("Refund to the client")}
              </label>
            </fieldset>
            <label>
              {t("Reason (required)")}
              <textarea value={reason} maxLength={REASON_MAX} onChange={(event) => setReason(event.target.value)} required />
            </label>
            <p role="alert">{error}</p>
            <div className="ac-actions">
              <button type="button" onClick={() => setDeciding(null)} disabled={busy}>
                {t("Cancel")}
              </button>
              <button className="ac-primary" disabled={busy}>
                {busy ? t("Please wait…") : t("Record decision")}
              </button>
            </div>
          </form>
        </AdminDialog>
      )}
    </>
  );
}
