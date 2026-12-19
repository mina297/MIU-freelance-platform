// Retain the confirmed ID in memory if the final HTTP response is lost. A retry
// then reconciles the same payment rather than asking Stripe to charge again.
export async function submitStripeCheckout({
  apiRequest,
  stripe,
  card,
  orderId,
  expectedAmount,
  billingDetails,
  confirmedId,
  t,
}) {
  if (!confirmedId.current) {
    const result = await apiRequest("/orders/stripe-intent", {
      method: "POST",
      json: { orderId },
    });
    if (!result.ok)
      throw new Error(
        t("Unable to prepare payment. Check your connection and try again."),
      );
    if (
      result.data.amount !== expectedAmount ||
      result.data.currency !== "egp"
    ) {
      throw new Error(t("The payment amount changed. Refresh and try again."));
    }
    if (result.data.status === "succeeded")
      confirmedId.current = result.data.paymentIntentId;
    else {
      const confirmed = await stripe.confirmCardPayment(
        result.data.clientSecret,
        { payment_method: { card, billing_details: billingDetails } },
      );
      if (confirmed.error)
        throw new Error(
          confirmed.error.type === "card_error"
            ? t(
                "Your card was declined or its details are incomplete. Check them and try again.",
              )
            : t(
                "Payment could not be confirmed. Check your connection and try again.",
              ),
        );
      if (confirmed.paymentIntent?.status !== "succeeded")
        throw new Error(
          t(
            "Payment confirmation is pending. Retry safely or check your payments page.",
          ),
        );
      confirmedId.current = confirmed.paymentIntent.id;
    }
  }
  const result = await apiRequest("/orders/stripe-confirm", {
    method: "POST",
    json: { paymentIntentId: confirmedId.current },
  });
  if (!result.ok)
    throw new Error(
      t(
        "Payment confirmation is pending. Retry safely or check your payments page.",
      ),
    );
  return result.data;
}
