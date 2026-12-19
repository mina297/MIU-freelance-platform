import { useLanguage } from "../../i18n/LanguageContext.js";
import { formatEGP } from "../../utils/formatEGP.js";
import { formatDate } from "../../utils/formatDate.js";
import { useState } from "react";
import { proposalLabel } from "./clientProposalModel.js";
import { Link } from "react-router-dom";
import { projectFailure, submitProposal as sendProposal } from "../../api/projectsApi.js";

const inputClass =
  "mt-2 w-full rounded-xl border border-[color:var(--theme-border,#ab95a1)] bg-[color:var(--theme-accent-surface,#faf7f9)] px-4 py-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-miu-red";

const FIELDS = ["priceEGP", "deliveryDays", "coverMessage"];

/** Quick checks before sending; the server validates again. */
function check(values) {
  const errors = {};
  if (!/^\d+(\.\d{1,2})?$/.test(String(values.priceEGP ?? "").trim()) || Number(values.priceEGP) <= 0)
    errors.priceEGP = "Enter a positive EGP price with at most two decimal places.";
  if (!/^\d+$/.test(String(values.deliveryDays ?? "").trim()) || Number(values.deliveryDays) < 1)
    errors.deliveryDays = "Enter the delivery time in whole days, at least one.";
  if (!String(values.coverMessage ?? "").trim()) errors.coverMessage = "Write a cover message.";
  return errors;
}

export default function ProposalForm({ project, proposal, onSubmitted }) {
  const { t, locale } = useLanguage();

  const [errors, setErrors] = useState({});
  const [sending, setSending] = useState(false);
  async function submitProposal(event) {
    event.preventDefault();
    if (sending) return;
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    let nextErrors = check(values);
    if (!Object.keys(nextErrors).length) {
      setSending(true);
      const result = await sendProposal(project.id, values);
      setSending(false);
      if (result.ok) {
        onSubmitted?.();
        return;
      }
      nextErrors = {
        ...Object.fromEntries((result.details ?? []).filter((item) => FIELDS.includes(item?.field)).map((item) => [item.field, item.message])),
        form: projectFailure(result),
      };
    }
    setErrors(nextErrors);
    const field = FIELDS.find((name) => nextErrors[name]);
    if (field) form.elements.namedItem(field)?.focus();
  }
  if (proposal)
    return (
      <section
        role="status"
        className="mt-8 rounded-2xl border-2 border-[color:var(--theme-border,#b5869a)] bg-[color:var(--theme-accent-surface,#f8e7ed)] p-7"
      >
        <h2 className="text-2xl font-bold">
          {t("Proposal sent")}
        </h2>
        <p className="mt-3 font-semibold">
          {t("Current status:")} {t(proposalLabel(proposal.status))}
        </p>
        <p className="mt-3">
          {t(
            "The client can now review your proposal. You can edit or withdraw it from My proposals while it is not yet decided.",
          )}
        </p>
        <dl className="mt-5 space-y-3">
          {proposal.status === "accepted" && (
            <div>
              <dt className="font-bold">{t("Project order")}</dt>
              <dd>
                <Link
                  className="inline-flex min-h-11 items-center text-[var(--theme-accent,var(--color-miu-red))] underline"
                  to="/student/orders"
                >
                  {t("View your orders")}
                </Link>
              </dd>
            </div>
          )}
          <div>
            <dt className="font-bold">{t("Your price")}</dt>
            <dd>{formatEGP(proposal.priceEGP, locale)}</dd>
          </div>
          <div>
            <dt className="font-bold">{t("Delivery time")}</dt>
            <dd>
              {proposal.deliveryDays} {t("days")}
            </dd>
          </div>
          <div>
            <dt className="font-bold">{t("Cover message")}</dt>
            <dd className="whitespace-pre-wrap break-words">
              {proposal.coverMessage}
            </dd>
          </div>
        </dl>
      </section>
    );
  return (
    <div className="mt-8 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_280px]">
      <form
        onSubmit={submitProposal}
        noValidate
        onChange={() => {
          setErrors({});
        }}
        aria-label={t("Proposal draft")}
        className="overflow-hidden rounded-2xl border-2 border-[color:var(--theme-border,#c9bac1)] bg-[var(--theme-surface,#fff)]"
      >
        <div className="border-b border-[color:var(--theme-border,#d8b3bf)] bg-[color:var(--theme-accent-surface,#f8e7ed)] px-5 py-5 sm:px-7">
          <p className="text-xs font-bold uppercase tracking-widest text-[color:var(--theme-accent,#9b2035)]">
            {t("Your approach. Your offer.")}
          </p>
          <h2 className="mt-2 text-xl font-bold">
            {t("Make a thoughtful first impression")}
          </h2>
          <p className="mt-2 text-sm leading-6 text-[color:var(--theme-muted-text,#694c5b)]">
            {t(
              "Explain how you will help, what you will deliver, and how long it will take.",
            )}
          </p>
        </div>
        <div className="space-y-7 p-5 sm:p-7">
          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <label htmlFor="proposal-price" className="text-sm font-bold">
                {t("Your price (EGP)")}
              </label>
              <input
                id="proposal-price"
                name="priceEGP"
                type="number"
                inputMode="decimal"
                placeholder={t("e.g. 5500")}
                className={inputClass}
                aria-invalid={Boolean(errors.priceEGP)}
                aria-describedby="proposal-price-help proposal-feedback"
              />
              <p
                id="proposal-price-help"
                className="mt-2 text-xs leading-5 text-[color:var(--theme-muted-text,#71606a)]"
              >
                {t("Your total price for the proposed work.")}
              </p>
            </div>
            <div>
              <label htmlFor="proposal-days" className="text-sm font-bold">
                {t("Delivery time (days)")}
              </label>
              <input
                id="proposal-days"
                name="deliveryDays"
                type="number"
                inputMode="numeric"
                placeholder={t("e.g. 14")}
                className={inputClass}
                aria-invalid={Boolean(errors.deliveryDays)}
                aria-describedby="proposal-days-help proposal-feedback"
              />
              <p
                id="proposal-days-help"
                className="mt-2 text-xs leading-5 text-[color:var(--theme-muted-text,#71606a)]"
              >
                {t("Estimate the time you need to complete the work.")}
              </p>
            </div>
          </div>
          <div>
            <label htmlFor="proposal-cover" className="text-sm font-bold">
              {t("Cover message")}
            </label>
            <textarea
              id="proposal-cover"
              name="coverMessage"
              rows={8}
              placeholder={t(
                "Introduce yourself, describe your approach, and explain what you will deliver…",
              )}
              className={`${inputClass} min-h-48 resize-y`}
              aria-invalid={Boolean(errors.coverMessage)}
              aria-describedby="proposal-cover-help proposal-feedback"
            />
            <p
              id="proposal-cover-help"
              className="mt-2 text-xs leading-5 text-[color:var(--theme-muted-text,#71606a)]"
            >
              {t(
                "Connect your experience to this brief. Keep your offer clear and specific.",
              )}
            </p>
          </div>
        </div>
        <div className="border-t border-[color:var(--theme-border,#c9bac1)] bg-[color:var(--theme-accent-surface,#faf7f9)] p-5 sm:p-7">
          <p
            id="proposal-preview-note"
            className="text-sm leading-6 text-[color:var(--theme-muted-text,#694c5b)]"
          >
            {t(
              "You can send one proposal per project. Leaving before sending clears your draft.",
            )}
          </p>
          <div
            id="proposal-feedback"
            role="status"
            className="mt-4 text-sm leading-6 text-[color:var(--theme-accent,#9b2035)]"
          >
            {Object.entries(errors).map(([key, message]) => (
              <p key={key}>{t(message)}</p>
            ))}
          </div>
          <button
            type="submit"
            disabled={sending}
            aria-describedby="proposal-preview-note"
            className="mt-4 min-h-12 w-full rounded-xl bg-miu-red px-5 font-bold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-miu-red sm:w-auto"
          >
            {sending ? t("Sending…") : t("Send proposal")}
          </button>
        </div>
      </form>
      <aside
        aria-label={t("Project brief summary")}
        className="overflow-hidden rounded-2xl border-2 border-[color:var(--theme-border,#b5869a)] bg-[color:var(--theme-accent-surface,#f5edf1)]"
      >
        <div className="bg-[#351923] p-6 text-white">
          <p className="text-xs font-bold uppercase tracking-widest text-[#ffd7de]">
            {t("The opportunity")}
          </p>
          <h2 className="mt-3 text-lg font-bold leading-7">{project.title}</h2>
        </div>
        <dl className="space-y-5 p-6">
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wider text-[color:var(--theme-muted-text,#71606a)]">
              {t("Project budget")}
            </dt>
            <dd className="mt-1 text-2xl font-bold">
              {formatEGP(project.budgetEGP, locale)}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wider text-[color:var(--theme-muted-text,#71606a)]">
              {t("Project deadline")}
            </dt>
            <dd className="mt-1 font-semibold">
              {formatDate(project.deadline, locale)}
            </dd>
          </div>
        </dl>
        <p className="mx-6 mb-6 border-t border-[color:var(--theme-border,#c9bac1)] pt-5 text-sm leading-6 text-[color:var(--theme-muted-text,#694c5b)]">
          {t(
            "Make sure your price and timeline reflect everything in the project brief.",
          )}
        </p>
      </aside>
    </div>
  );
}
