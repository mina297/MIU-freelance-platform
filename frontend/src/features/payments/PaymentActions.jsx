import { useState } from "react";
import { Link } from "react-router-dom";
import Button from "../../components/ui/Button.jsx";
import Card from "../../components/ui/Card.jsx";
import Modal from "../../components/ui/Modal.jsx";
import Textarea from "../../components/ui/Textarea.jsx";
import { useLanguage } from "../../i18n/LanguageContext.js";
import { formatEGP } from "../../utils/formatEGP.js";
import { cancelOrder, openDispute } from "../../api/paymentsApi.js";
import { DISPUTE_MAX, DISPUTE_MIN, actionErrorMessage } from "./paymentsModel.js";

/** Open the dedicated checkout for the currently due instalment. */
export function PayPanel({ escrow }) {
  const { t, locale } = useLanguage();
  if (!escrow.nextPayment) return null;
  return <Card as="section" className="payments-pay">
    <h2>{t(escrow.nextPayment.installment === 1 ? "First 50%" : "Final 50%")}</h2>
    <p className="payments-due">{formatEGP(escrow.nextPayment.amountEGP, locale)}</p>
    <Link className="payments-row-link" to={'/payments/' + escrow.orderId + '/checkout'}>{t("Continue to Stripe checkout")}</Link>
  </Card>;
}

export function CancelAction({ escrow, onDone }) {
  const { t, locale } = useLanguage();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const refund = escrow.escrowStatus !== "AWAITING_FUNDING";

  async function confirm() {
    setBusy(true);
    setError(null);
    const result = await cancelOrder(escrow.orderId);
    setBusy(false);
    if (result.ok || result.reason !== "unavailable") {
      setOpen(false);
      onDone(result);
    } else setError(t(actionErrorMessage(result)));
  }

  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        {refund ? t("Cancel order and refund") : t("Cancel order")}
      </Button>
      <Modal
        open={open}
        onClose={() => !busy && setOpen(false)}
        title={refund ? t("Cancel and refund this order?") : t("Cancel this order?")}
        actions={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)} disabled={busy}>{t("Keep order")}</Button>
            <Button variant="destructive" onClick={confirm} loading={busy} disabled={busy}>
              {refund ? t("Cancel and refund") : t("Cancel order")}
            </Button>
          </>
        }
      >
        <p>
          {refund
            ? t("{amount} held in escrow is refunded to you and the order ends.", { amount: formatEGP(escrow.heldEGP, locale) })
            : t("The order ends. Nothing has been charged.")}
        </p>
        {error && <p role="alert" className="payments-message is-error">{error}</p>}
      </Modal>
    </>
  );
}

export function DisputeAction({ escrow, onDone }) {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const trimmed = reason.trim();
  const invalid = trimmed.length < DISPUTE_MIN || trimmed.length > DISPUTE_MAX;

  async function submit() {
    if (invalid) {
      setError(t("Describe the problem in {min} to {max} characters.", { min: DISPUTE_MIN, max: DISPUTE_MAX }));
      return;
    }
    setBusy(true);
    setError(null);
    const result = await openDispute(escrow.orderId, trimmed);
    setBusy(false);
    if (result.ok || result.reason !== "unavailable") {
      setOpen(false);
      setReason("");
      onDone(result);
    } else setError(t(actionErrorMessage(result)));
  }

  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>{t("Open a dispute")}</Button>
      <Modal
        open={open}
        onClose={() => !busy && setOpen(false)}
        title={t("Open a dispute")}
        actions={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)} disabled={busy}>{t("Close")}</Button>
            <Button onClick={submit} loading={busy} disabled={busy}>{t("Send to Finance")}</Button>
          </>
        }
      >
        <p>{t("Funds stay held and further payments stop until the Finance committee decides.")}</p>
        <Textarea
          label={t("What went wrong?")}
          value={reason}
          maxLength={DISPUTE_MAX}
          onChange={(event) => setReason(event.target.value)}
          error={error ?? undefined}
          required
        />
      </Modal>
    </>
  );
}
