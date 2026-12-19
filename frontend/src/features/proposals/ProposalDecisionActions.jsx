import { useLanguage } from "../../i18n/LanguageContext.js";
import { useRef, useState } from "react";
import Button from "../../components/ui/Button.jsx";
import Modal from "../../components/ui/Modal.jsx";
import {
  acceptProposal,
  decideProposal,
  projectFailure,
} from "../../api/projectsApi.js";
import { newIdempotencyKey } from "../../api/apiClient.js";
import { proposalStudentName } from "./clientProposalModel.js";
import { formatEGP } from "../../utils/formatEGP.js";

/**
 * Accept or reject one proposal. Accepting creates the order on the server, so
 * onResult receives { order }; rejecting gives { proposal }.
 */
export default function ProposalDecisionActions({ proposal, project, onResult }) {
  const { t, locale } = useLanguage();

  const [decision, setDecision] = useState(null);
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  // One key per opened dialog, so a repeated click cannot create a second order.
  const [acceptKey, setAcceptKey] = useState(null);
  const keepButton = useRef(null);
  const eligible =
    project.status === "open" &&
    ["submitted", "shortlisted"].includes(proposal.status);
  const accepting = decision === "accept";
  function open(next) {
    setDecision(next);
    setAcceptKey(next === "accept" ? newIdempotencyKey() : null);
  }
  function dismiss() {
    if (sending) return;
    setDecision(null);
    setError("");
  }
  async function confirm() {
    if (sending) return;
    setSending(true);
    const result = accepting
      ? await acceptProposal(proposal.id, { idempotencyKey: acceptKey })
      : await decideProposal(proposal.id, "reject");
    setSending(false);
    if (!result.ok) {
      setError(projectFailure(result));
      return;
    }
    setDecision(null);
    setError("");
    onResult(accepting ? { order: result.data } : { proposal: result.data });
  }
  return (
    <>
      {eligible && (
        <div className="client-proposals__decisions">
          <Button onClick={() => open("accept")}>{t("Accept offer")}</Button>
          <Button variant="outline" onClick={() => open("reject")}>
            {t("Reject offer")}
          </Button>
        </div>
      )}
      <Modal
        open={Boolean(decision)}
        onClose={dismiss}
        initialFocusRef={keepButton}
        title={accepting ? t("Accept this offer?") : t("Reject this offer?")}
        description={
          accepting
            ? t(
                "Accepting selects this proposal and creates an order awaiting payment. The project stops taking proposals; other proposals keep their current status.",
              )
            : t("The student will see that this proposal was rejected. This cannot be undone.")
        }
        className="project-create__dialog"
        actions={
          <>
            <Button
              ref={keepButton}
              variant="outline"
              disabled={sending}
              onClick={dismiss}
            >
              {t("Keep proposal unchanged")}
            </Button>
            <Button
              variant={accepting ? "primary" : "destructive"}
              disabled={sending}
              onClick={confirm}
            >
              {sending
                ? t("Saving…")
                : accepting
                  ? t("Confirm acceptance")
                  : t("Confirm rejection")}
            </Button>
          </>
        }
      >
        <p className="font-semibold">{proposalStudentName(proposal)}</p>
        <p className="mt-3">
          {formatEGP(proposal.priceEGP, locale)} · {proposal.deliveryDays}{" "}
          {t("days delivery")}
        </p>
        {accepting && (
          <p className="mt-3 text-sm">
            {t("Payments run in sandbox mode, so no real money moves.")}
          </p>
        )}
        {error && (
          <p role="alert" className="project-create__alert mt-4">
            {t(error)}
          </p>
        )}
      </Modal>
    </>
  );
}
