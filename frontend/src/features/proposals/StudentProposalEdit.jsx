import { useLanguage } from "../../i18n/LanguageContext.js";
import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useAuth } from "../../hooks/useAuth.js";
import { useRemoteData } from "../../hooks/useRemoteData.js";
import {
  fieldErrors,
  loadMyProposal,
  projectFailure,
  updateProposal,
} from "../../api/projectsApi.js";
import Input from "../../components/ui/Input.jsx";
import Textarea from "../../components/ui/Textarea.jsx";
import Button from "../../components/ui/Button.jsx";
import LoadingState from "../../components/feedback/LoadingState.jsx";
import ErrorState from "../../components/feedback/ErrorState.jsx";
import { formatEGP } from "../../utils/formatEGP.js";
import { proposalEditable } from "./clientProposalModel.js";
import "../projects/project-create.css";
import "./student-proposals.css";

const FIELDS = ["priceEGP", "deliveryDays", "coverMessage"];

/** Quick checks before sending; the server validates again. */
function check(values) {
  const errors = {};
  if (!/^\d+(\.\d{1,2})?$/.test(values.priceEGP.trim()) || Number(values.priceEGP) <= 0)
    errors.priceEGP = "Enter a positive EGP price with at most two decimal places.";
  if (!/^\d+$/.test(values.deliveryDays.trim()) || Number(values.deliveryDays) < 1)
    errors.deliveryDays = "Enter the delivery time in whole days, at least one.";
  if (!values.coverMessage.trim()) errors.coverMessage = "Write a cover message.";
  return errors;
}

function EditForm({ proposal, project }) {
  const { t, locale } = useLanguage();

  const [values, setValues] = useState(() => ({
    priceEGP: String(proposal.priceEGP),
    deliveryDays: String(proposal.deliveryDays),
    coverMessage: proposal.coverMessage,
  }));
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(null);
  const heading = useRef(null);
  const form = useRef(null);
  useEffect(() => {
    heading.current?.focus();
  }, [saved]);
  useEffect(() => {
    const name = FIELDS.find((field) => errors[field]);
    if (name) form.current?.elements.namedItem(name)?.focus();
  }, [errors]);
  async function save(event) {
    event.preventDefault();
    if (saving) return;
    const found = check(values);
    if (Object.keys(found).length) {
      setErrors(found);
      return;
    }
    setSaving(true);
    const result = await updateProposal(proposal.id, values);
    setSaving(false);
    if (result.ok) {
      setErrors({});
      setSaved(result.data);
    } else setErrors({ ...fieldErrors(result, FIELDS), form: projectFailure(result) });
  }
  const field = (name, label, props = {}) => ({
    name,
    id: `edit-proposal-${name}`,
    label,
    required: true,
    value: values[name],
    error: t(errors[name]),
    onChange: (event) =>
      setValues((current) => ({ ...current, [name]: event.target.value })),
    ...props,
  });
  return (
    <main className="project-create student-proposals">
      <section className="project-create__hero">
        <div className="project-create__container">
          <div className="project-create__hero-links">
            <Link to="/student/proposals">{t("My proposals")}</Link>
          </div>
          <p className="project-create__eyebrow">
            {t("MAKE YOUR APPROACH COUNT")}
          </p>
          <h1 ref={heading} tabIndex={-1}>
            {saved ? (
              <>
                {t("A stronger offer.")}
                <br />
                <em>{t("Ready for review.")}</em>
              </>
            ) : (
              <>
                {t("Refine your offer.")}
                <br />
                <em>{t("Keep the idea moving.")}</em>
              </>
            )}
          </h1>
          <p>{project.title}</p>
        </div>
      </section>
      <div className="project-create__container student-proposals__body">
        <section className="project-create__panel">
          {saved ? (
            <div className="project-create__brief">
              <h2 className="text-2xl font-bold">{t("Proposal updated")}</h2>
              <p className="mt-4" role="status">
                {t(
                  "Your offer is now {value0} with a {value1}-day delivery estimate. Its review status is unchanged.",
                  {
                    value0: formatEGP(saved.priceEGP, locale),
                    value1: saved.deliveryDays,
                  },
                )}
              </p>
              <div className="project-create__success-links">
                <Link to="/student/proposals">
                  {t("Return to My proposals")}
                </Link>
                <Button variant="outline" onClick={() => setSaved(null)}>
                  {t("Continue editing")}
                </Button>
              </div>
            </div>
          ) : (
            <form ref={form} noValidate onSubmit={save}>
              <div className="project-create__fields">
                <h2 className="text-2xl font-bold">
                  {t("Update your proposal")}
                </h2>
                <p className="student-proposals__disclosure">
                  {t(
                    "Update your price, delivery estimate and approach. Your offer keeps its current review status. Unsaved changes clear when you leave.",
                  )}
                </p>
                {Object.keys(errors).length > 0 && (
                  <p role="alert" className="project-create__alert">
                    {t(errors.form ?? "Check the highlighted fields.")}
                  </p>
                )}
                <div className="project-create__field-row">
                  <Input
                    {...field("priceEGP", t("Your price (EGP)"), {
                      inputMode: "decimal",
                    })}
                  />
                  <Input
                    {...field("deliveryDays", t("Delivery time (days)"), {
                      inputMode: "numeric",
                    })}
                  />
                </div>
                <Textarea
                  {...field("coverMessage", t("Cover message"), { rows: 7 })}
                />
              </div>
              <div className="project-create__actions">
                <Link
                  to="/student/proposals"
                  className="text-[var(--theme-accent,var(--color-miu-red))] underline"
                >
                  {t("Discard unsaved changes")}
                </Link>
                <Button type="submit" disabled={saving}>
                  {saving ? t("Saving…") : t("Save changes")}
                </Button>
              </div>
            </form>
          )}
        </section>
      </div>
    </main>
  );
}

function Unavailable({ message }) {
  const { t } = useLanguage();
  return (
    <main className="project-create">
      <div className="project-create__container project-create__brief">
        <h1 className="text-3xl font-bold">
          {t("Proposal unavailable for editing")}
        </h1>
        <p className="mt-4">{t(message)}</p>
        <Link
          className="mt-6 inline-flex min-h-11 items-center text-[var(--theme-accent,var(--color-miu-red))] underline"
          to="/student/proposals"
        >
          {t("Return to My proposals")}
        </Link>
      </div>
    </main>
  );
}

/** `data` ({ proposal, project }) skips the request; tests pass it. */
export default function StudentProposalEdit({ data }) {
  const { t } = useLanguage();
  const { proposalId } = useParams();
  const { session } = useAuth();
  const remote = useRemoteData(data, () => loadMyProposal(proposalId), proposalId);
  if (remote.state === "loading")
    return (
      <main className="project-create">
        <div className="project-create__container project-create__brief">
          <LoadingState message={t("Loading proposal…")} />
        </div>
      </main>
    );
  if (remote.state === "error")
    return remote.reason === "not_found" ? (
      <Unavailable message="This proposal is unavailable or does not belong to your account." />
    ) : (
      <main className="project-create">
        <div className="project-create__container project-create__brief">
          <ErrorState
            title={t("This proposal could not be loaded")}
            onRetry={remote.retry}
          />
        </div>
      </main>
    );
  const { proposal, project } = remote.data;
  if (!proposalEditable(proposal, project))
    return (
      <Unavailable message="Only proposals that are still under review on an open project can be edited." />
    );
  return (
    <EditForm
      key={`${session.user?.id}:${proposal.id}`}
      proposal={proposal}
      project={project}
    />
  );
}
