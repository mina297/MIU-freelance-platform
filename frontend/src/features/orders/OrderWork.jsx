import { useLanguage } from "../../i18n/LanguageContext.js";
import { useState } from "react";
import Button from "../../components/ui/Button.jsx";
import Textarea from "../../components/ui/Textarea.jsx";
import Select from "../../components/ui/Select.jsx";
import { orderActions } from "./orderApiModel.js";
import {
  addRequirement,
  completeOrder,
  requestRevision,
  submitDelivery,
  submitReview,
} from "../../api/ordersApi.js";

const when = (value, locale) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? ""
    : date.toLocaleString(locale, { dateStyle: "medium", timeStyle: "short" });
};

function actionFailure(result) {
  if (result.reason === "unavailable")
    return "The service could not be reached. Check your connection and try again.";
  if (result.reason === "unauthorized") return "Your session ended. Sign in again.";
  return result.message ?? "This change could not be saved. Reload and try again.";
}

/** One text field with a submit button; clears itself after a successful send. */
function TextAction({ label, button, maxLength, onSend }) {
  const { t } = useLanguage();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function send(event) {
    event.preventDefault();
    if (!text.trim()) {
      setError(t("Write something before sending."));
      return;
    }
    setBusy(true);
    setError("");
    const result = await onSend(text.trim());
    setBusy(false);
    if (result.ok) setText("");
    else setError(t(actionFailure(result)));
  }
  return (
    <form className="order-work__form" onSubmit={send} noValidate>
      <Textarea
        label={label}
        value={text}
        maxLength={maxLength}
        error={error || undefined}
        onChange={(event) => {
          setText(event.target.value);
          setError("");
        }}
      />
      <Button type="submit" disabled={busy}>
        {busy ? t("Sending…") : button}
      </Button>
    </form>
  );
}

function ReviewForm({ orderId, onDone }) {
  const { t } = useLanguage();
  const [rating, setRating] = useState("5");
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function send(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const result = await submitReview(orderId, { rating: Number(rating), comment });
    setBusy(false);
    if (result.ok) onDone();
    else setError(t(actionFailure(result)));
  }
  return (
    <form className="order-work__form" onSubmit={send} noValidate>
      <Select label={t("Rating")} value={rating} onChange={(event) => setRating(event.target.value)}>
        {["5", "4", "3", "2", "1"].map((value) => (
          <option key={value} value={value}>
            {t("{value0} of 5", { value0: value })}
          </option>
        ))}
      </Select>
      <Textarea
        label={t("Comment (optional)")}
        value={comment}
        maxLength={2000}
        onChange={(event) => setComment(event.target.value)}
      />
      {error && (
        <p role="alert" className="project-create__alert">
          {error}
        </p>
      )}
      <Button type="submit" disabled={busy}>
        {busy ? t("Sending…") : t("Publish review")}
      </Button>
    </form>
  );
}

/** Requirement notes, deliveries, revisions, completion and the review for one order. */
export default function OrderWork({ order, role, work, onChanged }) {
  const { t, locale } = useLanguage();
  const can = orderActions(order, role);
  const [completing, setCompleting] = useState(false);
  const [completeError, setCompleteError] = useState("");
  const after = (promise) =>
    promise.then((result) => {
      if (result.ok) onChanged();
      return result;
    });
  async function complete() {
    setCompleting(true);
    setCompleteError("");
    const result = await completeOrder(order.id);
    setCompleting(false);
    if (result.ok) onChanged();
    else setCompleteError(t(actionFailure(result)));
  }
  const latest = work.deliveries.at(-1);
  return (
    <div className="order-work">
      <section className="project-create__panel service-order__panel" aria-labelledby="order-notes">
        <h2 id="order-notes">{t("Requirements and notes")}</h2>
        <p>{t("The client adds requirement notes here; both of you can read them.")}</p>
        {work.requirements.length ? (
          <ol className="order-work__list">
            {work.requirements.map((note) => (
              <li key={note.id}>
                <p>{note.note}</p>
                <small>{when(note.createdAt, locale)}</small>
              </li>
            ))}
          </ol>
        ) : (
          <p>{t("No requirement notes yet.")}</p>
        )}
        {can.addNote && (
          <TextAction
            label={t("Add a requirement note")}
            button={t("Add note")}
            maxLength={2000}
            onSend={(note) => after(addRequirement(order.id, note))}
          />
        )}
      </section>

      <section className="project-create__panel service-order__panel" aria-labelledby="order-deliveries">
        <h2 id="order-deliveries">{t("Deliveries")}</h2>
        {order.status === "awaiting_payment" && (
          <p>{t("Work starts after the first payment is held in escrow.")}</p>
        )}
        {work.deliveries.length ? (
          <ol className="order-work__list">
            {work.deliveries.map((delivery) => (
              <li key={delivery.id}>
                <h3>{t("Delivery {value0}", { value0: delivery.number })}</h3>
                <p>{delivery.message}</p>
                <small>{when(delivery.createdAt, locale)}</small>
                {delivery.revisionRequest && (
                  <div className="order-work__revision">
                    <strong>{t("Changes requested")}</strong>
                    <p>{delivery.revisionRequest.reason}</p>
                    <small>{when(delivery.revisionRequest.createdAt, locale)}</small>
                  </div>
                )}
              </li>
            ))}
          </ol>
        ) : (
          <p>{t("No deliveries yet.")}</p>
        )}
        {can.deliver && (
          <TextAction
            label={
              order.status === "revision_requested"
                ? t("Describe the revised delivery")
                : t("Describe what you are delivering")
            }
            button={t("Submit delivery")}
            maxLength={5000}
            onSend={(message) => after(submitDelivery(order.id, message))}
          />
        )}
        {can.complete && latest && (
          <div className="order-work__decision">
            <h3>{t("Review delivery {value0}", { value0: latest.number })}</h3>
            <p>
              {t(
                "Accept it to complete the order, or ask for changes. After you accept, pay the remaining balance from the payment page.",
              )}
            </p>
            {completeError && (
              <p role="alert" className="project-create__alert">
                {completeError}
              </p>
            )}
            <Button onClick={complete} disabled={completing}>
              {completing ? t("Accepting…") : t("Accept delivery and complete order")}
            </Button>
            <TextAction
              label={t("What should change?")}
              button={t("Request changes")}
              maxLength={2000}
              onSend={(reason) => after(requestRevision(order.id, reason))}
            />
          </div>
        )}
      </section>

      {order.status === "completed" && (
        <section className="project-create__panel service-order__panel" aria-labelledby="order-review">
          <h2 id="order-review">{t("Review")}</h2>
          {work.review ? (
            <div>
              <p>
                <strong>{t("{value0} of 5", { value0: work.review.rating })}</strong>
              </p>
              {work.review.comment && <p>{work.review.comment}</p>}
              <small>{when(work.review.createdAt, locale)}</small>
            </div>
          ) : can.review ? (
            <ReviewForm orderId={order.id} onDone={onChanged} />
          ) : (
            <p>{t("The client has not reviewed this order yet.")}</p>
          )}
        </section>
      )}
    </div>
  );
}
