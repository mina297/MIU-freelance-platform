import { useLanguage } from "../../i18n/LanguageContext.js";
import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import Button from "../../components/ui/Button.jsx";
import Modal from "../../components/ui/Modal.jsx";
import { projectFailure, withdrawProposal } from "../../api/projectsApi.js";

const CHANGE_RULE =
  "Only submitted or shortlisted offers on an open project without commitments can be changed.";

export default function StudentProposalActions({
  proposal,
  projectTitle,
  projectOpen,
  onWithdraw,
}) {
  const { t } = useLanguage();

  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const keepButton = useRef(null);
  // The server rechecks; this only decides which buttons to offer.
  const changeable =
    projectOpen && ["submitted", "shortlisted"].includes(proposal.status);
  const editError = changeable ? null : CHANGE_RULE;
  const withdrawError = editError;
  function dismiss() {
    if (busy) return;
    setOpen(false);
    setError("");
  }
  async function confirm() {
    if (busy) return;
    setBusy(true);
    const result = await withdrawProposal(proposal.id);
    setBusy(false);
    if (!result.ok) {
      setError(projectFailure(result));
      return;
    }
    setOpen(false);
    onWithdraw();
  }
  return (
    <div className="student-proposals__actions">
      <div className="project-create__success-links">
        {!editError && (
          <Link to={`/student/proposals/${proposal.id}/edit`}>
            {t("Edit proposal")}
          </Link>
        )}
        {!withdrawError && (
          <Button variant="outline" onClick={() => setOpen(true)}>
            {t("Withdraw proposal")}
          </Button>
        )}
      </div>
      {(withdrawError || editError) && (
        <p className="project-create__action-help">
          {t(withdrawError ?? editError)}
        </p>
      )}
      <Modal
        open={open}
        onClose={dismiss}
        initialFocusRef={keepButton}
        title={t("Withdraw this proposal?")}
        description={t(
          "The client will see it as withdrawn. A withdrawn proposal cannot be sent again for this project.",
        )}
        className="project-create__dialog"
        actions={
          <>
            <Button ref={keepButton} variant="outline" onClick={dismiss}>
              {t("Keep proposal unchanged")}
            </Button>
            <Button variant="destructive" onClick={confirm} disabled={busy}>
              {t("Confirm withdrawal")}
            </Button>
          </>
        }
      >
        <p className="font-semibold">{projectTitle}</p>
        {error && (
          <p role="alert" className="project-create__alert mt-4">
            {t(error)}
          </p>
        )}
      </Modal>
    </div>
  );
}
