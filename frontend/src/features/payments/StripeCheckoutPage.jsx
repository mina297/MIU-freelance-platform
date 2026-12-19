import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import toast from "react-hot-toast";
import { useAuth } from "../../hooks/useAuth.js";
import { useLanguage } from "../../i18n/LanguageContext.js";
import { apiRequest } from "../../api/apiClient.js";
import { getEscrow } from "../../api/paymentsApi.js";
import { formatEGP } from "../../utils/formatEGP.js";
import Card from "../../components/ui/Card.jsx";
import Input from "../../components/ui/Input.jsx";
import Button from "../../components/ui/Button.jsx";
import { ROLES } from "../auth/session.js";
import { submitStripeCheckout } from "./stripeCheckout.js";
import "./payments.css";
import "./stripe-checkout.css";

export default function StripeCheckoutPage() {
  const { session } = useAuth();
  const { orderId } = useParams();
  const { t } = useLanguage();
  if (session.status !== "authenticated")
    return (
      <main className="payments-main">
        <h1>{t("Stripe checkout")}</h1>
        <Link to="/login">{t("Sign in to continue")}</Link>
      </main>
    );
  if (session.user.role !== ROLES.CLIENT)
    return (
      <main className="payments-main">
        <p>{t("Only the client of this order can pay.")}</p>
      </main>
    );
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(orderId || ""))
    return (
      <main className="payments-main">
        <h1>{t("Stripe checkout")}</h1>
        <Card>
          <p>{t("Choose an order from Payments to open its checkout.")}</p>
          <Link className="payments-back" to="/payments">{t("Back to payments")}</Link>
        </Card>
      </main>
    );
  return (
    <Checkout
      key={`${session.user.id}:${orderId}`}
      orderId={orderId}
      user={session.user}
    />
  );
}

function Checkout({ orderId, user }) {
  const { t, locale, language } = useLanguage();
  const navigate = useNavigate();
  const [state, setState] = useState({ phase: "loading" });
  const [retry, setRetry] = useState(0);
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const numberRef = useRef(null);
  const expiryRef = useRef(null);
  const cvcRef = useRef(null);
  const payment = useRef(null);
  const submitting = useRef(false);
  const confirmedId = useRef(null);

  useEffect(() => {
    let active = true;
    Promise.all([
      getEscrow(orderId),
      apiRequest("/payments/stripe-config"),
      apiRequest(`/orders/${encodeURIComponent(orderId)}`),
    ]).then(([order, config, snapshot]) => {
      if (!active) return;
      if (!order.ok || !config.ok || !snapshot.ok) setState({ phase: "error" });
      else
        setState({
          phase: "ready",
          escrow: order.escrow,
          config: config.data,
          order: snapshot.data,
        });
    });
    return () => {
      active = false;
    };
  }, [orderId, retry]);

  const enabled =
    state.phase === "ready" &&
    state.config.enabled &&
    Boolean(state.escrow.nextPayment);
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    const mounted = [];
    import("@stripe/stripe-js/pure")
      .then(({ loadStripe }) =>
        loadStripe(state.config.publishableKey, {
          locale: language === "ar" ? "ar" : "en",
        }),
      )
      .then((stripe) => {
        if (!active) return;
        if (!stripe) throw new Error("Stripe unavailable");
        const elements = stripe.elements();
        const refs = [numberRef, expiryRef, cvcRef];
        const types = ["cardNumber", "cardExpiry", "cardCvc"];
        const readyTypes = new Set();
        types.forEach((type, index) => {
          const element = elements.create(type, {
            style: { base: { fontSize: "16px", color: "#29272a" } },
          });
          mounted.push(element);
          element.on("change", (event) =>
            setError(event.error ? t("Check your card details.") : ""),
          );
          element.on("ready", () => {
            readyTypes.add(type);
            if (active && readyTypes.size === 3) setReady(true);
          });
          element.mount(refs[index].current);
        });
        payment.current = { stripe, card: mounted[0] };
      })
      .catch(() => {
        if (active)
          setError(
            t("The payment service could not load. Refresh and try again."),
          );
      });
    return () => {
      active = false;
      mounted.forEach((element) => element.destroy());
      payment.current = null;
    };
  }, [enabled, state.config?.publishableKey, language, t]);

  async function submit(event) {
    event.preventDefault();
    if (submitting.current || !payment.current) return;
    const form = event.currentTarget;
    if (!form.reportValidity()) return;
    const values = new FormData(form);
    if (
      ["name", "email", "phone", "holder"].some(
        (field) => !String(values.get(field)).trim(),
      )
    ) {
      setError(t("Complete all required fields."));
      return;
    }
    submitting.current = true;
    setBusy(true);
    setError("");
    try {
      await submitStripeCheckout({
        apiRequest,
        ...payment.current,
        orderId,
        expectedAmount: Math.round(state.escrow.nextPayment.amountEGP * 100),
        confirmedId,
        t,
        billingDetails: {
          name: values.get("holder").trim(),
          email: values.get("email").trim(),
          phone: values.get("phone").trim(),
        },
      });
      toast.success(t("Stripe test payment received."));
      navigate(`/payments/${orderId}`, { replace: true });
    } catch (failure) {
      setError(failure.message);
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  return (
    <main className="payments-main stripe-checkout">
      <Link className="payments-back" to={`/payments/${orderId}`}>
        {t("Back to payments")}
      </Link>
      <header className="payments-title">
        <h1>{t("Stripe checkout")}</h1>
        <p>
          {t("Stripe test mode. Use test cards only; no real money moves.")}
        </p>
      </header>
      {state.phase === "loading" && (
        <p role="status">{t("Loading checkout…")}</p>
      )}
      {state.phase === "error" && (
        <Card>
          <p role="alert">
            {t(
              "This order could not be loaded. Check your session and connection.",
            )}
          </p>
          <Button
            onClick={() => {
              setState({ phase: "loading" });
              setRetry((n) => n + 1);
            }}
          >
            {t("Try again")}
          </Button>
        </Card>
      )}
      {state.phase === "ready" && !state.escrow.nextPayment && (
        <Card>
          <p>{t("There is no payment due for this order.")}</p>
          <Link to="/payments">{t("Back to payments")}</Link>
        </Card>
      )}
      {state.phase === "ready" && state.escrow.nextPayment && (
        <div className="stripe-checkout-grid">
          <Card as="section">
            {!state.config.enabled ? (
              <p role="status">
                {t(
                  "Stripe test checkout is not configured. Please try again later.",
                )}
              </p>
            ) : (
              <form onSubmit={submit} className="stripe-checkout-form">
                <fieldset disabled={busy}>
                  <legend>{t("Customer")}</legend>
                  <Input
                    label={t("Full name")}
                    name="name"
                    autoComplete="name"
                    defaultValue={user.displayName || ""}
                    required
                    maxLength={150}
                  />
                  <Input
                    label={t("Email")}
                    name="email"
                    type="email"
                    autoComplete="email"
                    defaultValue={user.email || ""}
                    required
                    maxLength={254}
                  />
                  <Input
                    label={t("Phone")}
                    name="phone"
                    type="tel"
                    autoComplete="tel"
                    required
                    maxLength={25}
                    pattern="[+0-9\(\) .\-]{7,25}"
                  />
                </fieldset>
                <fieldset disabled={busy}>
                  <legend>{t("Payment")}</legend>
                  <Input
                    label={t("Cardholder name")}
                    name="holder"
                    autoComplete="cc-name"
                    required
                    maxLength={150}
                  />
                  <label className="stripe-field">
                    {t("Card number")}
                    <div ref={numberRef} className="stripe-element" dir="ltr" />
                  </label>
                  <div className="stripe-card-row">
                    <label className="stripe-field">
                      {t("Expiry date")}
                      <div
                        ref={expiryRef}
                        className="stripe-element"
                        dir="ltr"
                      />
                    </label>
                    <label className="stripe-field">
                      {t("Security code")}
                      <div ref={cvcRef} className="stripe-element" dir="ltr" />
                    </label>
                  </div>
                </fieldset>
                {error && (
                  <p role="alert" className="payments-message is-error">
                    {error}
                  </p>
                )}
                <Button type="submit" loading={busy} disabled={busy || !ready}>
                  {t("Pay {amount}", {
                    amount: formatEGP(
                      state.escrow.nextPayment.amountEGP,
                      locale,
                    ),
                  })}
                </Button>
              </form>
            )}
          </Card>
          <Card as="section">
            <h2>{t("Order summary")}</h2>
            <p>
              {t("Order")}: {orderId}
            </p>
            <ul className="stripe-summary-items">
              {state.order.terms?.package ? (
                <li>
                  {state.order.terms.package.name} —{" "}
                  {formatEGP(state.order.terms.package.priceEGP, locale)}
                </li>
              ) : (
                <li>
                  {state.order.terms?.project?.title || t("Project")} —{" "}
                  {formatEGP(state.escrow.totalEGP, locale)}
                </li>
              )}
              {state.order.terms?.extras?.map((extra) => (
                <li key={extra.id}>
                  {extra.title} — {formatEGP(extra.additionalPriceEGP, locale)}
                </li>
              ))}
            </ul>
            <dl className="stripe-summary">
              <div>
                <dt>{t("Agreed price")}</dt>
                <dd>{formatEGP(state.escrow.totalEGP, locale)}</dd>
              </div>
              <div>
                <dt>{t("Held in escrow")}</dt>
                <dd>{formatEGP(state.escrow.heldEGP, locale)}</dd>
              </div>
              <div>
                <dt>
                  {t(
                    state.escrow.nextPayment.installment === 1
                      ? "First 50%"
                      : "Final 50%",
                  )}
                </dt>
                <dd>{formatEGP(state.escrow.nextPayment.amountEGP, locale)}</dd>
              </div>
              <div>
                <dt>{t("Due now")}</dt>
                <dd>{formatEGP(state.escrow.nextPayment.amountEGP, locale)}</dd>
              </div>
            </dl>
            <p>
              {t(
                "Digital services: no shipping address or shipping fee is required.",
              )}
            </p>
          </Card>
        </div>
      )}
    </main>
  );
}
