import { useRef, useState } from "react";
import { ShieldCheck } from "lucide-react";
import Button from "../../components/ui/Button.jsx";
import Card from "../../components/ui/Card.jsx";
import Modal from "../../components/ui/Modal.jsx";
import RadioGroup from "../../components/ui/RadioGroup.jsx";
import Textarea from "../../components/ui/Textarea.jsx";
import { useLanguage } from "../../i18n/LanguageContext.js";
import { formatEGP } from "../../utils/formatEGP.js";
import { newIdempotencyKey } from "../../api/apiClient.js";
import { cancelOrder, openDispute, payOrder } from "../../api/paymentsApi.js";
import { DISPUTE_MAX, DISPUTE_MIN, SANDBOX_OUTCOMES, actionErrorMessage } from "./paymentsModel.js";

/**
 * Runs one escrow action. `onDone` receives the API result so the page can refetch;
 * definitive answers (success or a server refusal) end the attempt, but a network
 * failure keeps the same idempotency key so a retry cannot charge twice.
 */
export function PayPanel({ escrow, onDone }) {
  const { t, locale } = useLanguage();
  const [outcome, setOutcome] = useState("success");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);
  const key = useRef(null);
  const next = escrow.nextPayment;
  if (!next) return null;
  const label = next.installment === 1 ? t("First 50%") : t("Final 50%");

  async function pay() {
    setBusy(true);
    setMessage(null);
    key.current ??= newIdempotencyKey();
    const result = await payOrder({
      orderId: escrow.orderId,
      amountEGP: next.amountEGP,
      testScenario: outcome,
      idempotencyKey: key.current,
    });
    setBusy(false);
    if (!result.ok && result.reason === "unavailable") {
      setMessage({ kind: "error", text: actionErrorMessage(result) });
      return; // keep the key: retrying the same attempt is safe
    }
    key.current = null;
    const declined = result.ok && result.data?.status === "FAILED";
    setMessage(
      result.ok
        ? { kind: declined ? "error" : "success", text: declined ? t("The sandbox payment was declined. Nothing was charged. You can try again.") : t("Payment received in the sandbox and held in escrow.") }
        : { kind: "error", text: t(actionErrorMessage(result)) },
    );
    onDone(result);
  }

  return (
    <Card as="section" className="payments-pay" aria-labelledby="pay-title">
      <h2 id="pay-title">{t("Pay {part}", { part: label })}</h2>
      <p className="payments-due">{formatEGP(next.amountEGP, locale)}</p>
      <p className="payments-simulated">
        <ShieldCheck size={16} aria-hidden="true" />
        {t("Sandbox only. No card details are collected. Choose the result you want to test.")}
      </p>
      <RadioGroup
        name="sandbox-outcome"
        label={t("Sandbox result")}
        options={SANDBOX_OUTCOMES.map((o) => ({ value: o.value, label: t(o.label) }))}
        value={outcome}
        onChange={(event) => setOutcome(event.target?.value ?? event)}
        disabled={busy}
      />
      <Button onClick={pay} loading={busy} disabled={busy}>
        {t("Pay {amount}", { amount: formatEGP(next.amountEGP, locale) })}
      </Button>
      {message && (
        <p role="status" className={`payments-message is-${message.kind}`}>{message.text}</p>
      )}
    </Card>
  );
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
