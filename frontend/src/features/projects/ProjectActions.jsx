import { useLanguage } from "../../i18n/LanguageContext.js";
import { useEffect, useRef, useState } from "react";
import Modal from "../../components/ui/Modal.jsx";
import Button from "../../components/ui/Button.jsx";
import { changeProject, projectFailure } from "../../api/projectsApi.js";

/**
 * Close (open only) or cancel (open or closed) one of the client's projects.
 * The server refuses both once an order exists, and the page reloads on success.
 */
export default function ProjectActions({ project, onChanged }) {
  const { t } = useLanguage();

  const [action, setAction] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [sending, setSending] = useState(false);
  const keepButton = useRef(null);
  const feedback = useRef(null);
  useEffect(() => {
    if (notice && !action) feedback.current?.focus();
  }, [notice, action]);
  const canClose = project.status === "open";
  const canCancel = ["open", "closed"].includes(project.status);
  if (!canClose && !canCancel) return null;
  const closing = action === "close";
  function dismiss() {
    if (sending) return;
    setAction(null);
    setError("");
  }
  async function confirm() {
    if (sending) return;
    setSending(true);
    const result = await changeProject(project.id, action);
    setSending(false);
    if (!result.ok) {
      setError(projectFailure(result));
      return;
    }
    setNotice(
      closing
        ? "Project closed. New proposals are no longer accepted."
        : "Project cancelled. New proposals are no longer accepted.",
    );
    setAction(null);
    setError("");
    onChanged?.();
  }
  return (
    <div className="project-create__lifecycle">
      <p ref={feedback} role="status" tabIndex={-1}>
        {t(notice)}
      </p>
      <div className="project-create__lifecycle-buttons">
        {canClose && (
          <Button
            variant="outline"
            aria-label={t("Close project: {value0}", { value0: project.title })}
            onClick={() => {
              setNotice("");
              setAction("close");
            }}
          >
            {t("Close project")}
          </Button>
        )}
        <Button
          variant="outline"
          aria-label={t("Cancel project: {value0}", { value0: project.title })}
          onClick={() => {
            setNotice("");
            setAction("cancel");
          }}
        >
          {t("Cancel project")}
        </Button>
      </div>
      <Modal
        open={Boolean(action)}
        onClose={dismiss}
        title={closing ? t("Close this project?") : t("Cancel this project?")}
        description={
          closing
            ? t(
                "This stops new proposals. The brief stays available by its direct link.",
              )
            : t(
                "This marks the project as cancelled and stops new proposals. A cancelled project cannot be reopened.",
              )
        }
        initialFocusRef={keepButton}
        className="project-create__dialog"
        actions={
          <>
            <Button
              ref={keepButton}
              variant="outline"
              disabled={sending}
              onClick={dismiss}
            >
              {t("Keep project unchanged")}
            </Button>
            <Button
              variant={closing ? "primary" : "destructive"}
              disabled={sending}
              onClick={confirm}
            >
              {sending
                ? t("Saving…")
                : closing
                  ? t("Confirm close")
                  : t("Confirm cancellation")}
            </Button>
          </>
        }
      >
        <p className="font-semibold">{project.title}</p>
        <p className="mt-3 text-sm">
          {t(
            "Existing proposals are kept. A project that already has an order cannot be closed or cancelled.",
          )}
        </p>
        {error && (
          <p className="project-create__alert mt-4" role="alert">
            {t(error)}
          </p>
        )}
      </Modal>
    </div>
  );
}
