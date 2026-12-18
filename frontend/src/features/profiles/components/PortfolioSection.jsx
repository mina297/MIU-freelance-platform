import { useLanguage } from "../../../i18n/LanguageContext.js";
import { useCallback, useContext, useEffect, useState } from "react";
import { AuthContext } from "../../../contexts/AuthContext.js";
import Modal from "../../../components/ui/Modal.jsx";
import Button from "../../../components/ui/Button.jsx";
import PortfolioGallery from "./PortfolioGallery.jsx";
import PortfolioItemForm from "./PortfolioItemForm.jsx";
import PortfolioItemModal from "./PortfolioItemModal.jsx";
import { getResolvedPortfolioItems } from "../utils/portfolioStorage.js";
import { ownsProfile } from "../utils/profileOwnership.js";
import { isServerProfileId } from "../utils/remoteStudentProfile.js";
import {
  deleteRemotePortfolioItem,
  fetchOwnPortfolio,
  fetchPublicPortfolio,
  savePortfolioItem,
} from "../utils/remotePortfolio.js";

export default function PortfolioSection({
  studentId,
  isOwner = false,
  onPortfolioChange,
}) {
  const { t } = useLanguage();

  const auth = useContext(AuthContext);
  const session = auth?.session;
  const remote = isServerProfileId(studentId);
  // Sample (mock) students are read-only; only backend accounts can edit.
  const allowed =
    remote && isOwner && ownsProfile(session, studentId, "student");
  const [items, setItems] = useState(() =>
    remote ? [] : getResolvedPortfolioItems(studentId),
  );
  const [busy, setBusy] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [selected, setSelected] = useState(null);
  const [editor, setEditor] = useState(null);
  const [pendingDelete, setPendingDelete] = useState(null);
  const [message, setMessage] = useState("");
  const loadRemote = useCallback(async () => {
    const result = allowed
      ? await fetchOwnPortfolio(studentId)
      : await fetchPublicPortfolio(studentId);
    setLoadFailed(!result.ok);
    if (result.ok) setItems(result.items);
  }, [allowed, studentId]);
  useEffect(() => {
    if (!remote) return undefined;
    let active = true;
    (allowed ? fetchOwnPortfolio(studentId) : fetchPublicPortfolio(studentId))
      .then((result) => {
        if (!active) return;
        setLoadFailed(!result.ok);
        if (result.ok) setItems(result.items);
      });
    return () => {
      active = false;
    };
  }, [remote, allowed, studentId]);
  const refresh = () => {
    if (remote) loadRemote();
    onPortfolioChange?.();
  };
  async function saveRemote(item) {
    setBusy(true);
    const result = await savePortfolioItem(item, {
      existingId: editor?.mode === "edit" ? editor.item.id : undefined,
    });
    setBusy(false);
    if (result.ok) {
      refresh();
      setEditor(null);
      setMessage("Portfolio item saved to your account.");
      return;
    }
    if (result.imageFailed) refresh();
    setMessage(
      Object.values(result.errors ?? {})[0] ??
        "Could not save this portfolio item. Try again.",
    );
  }
  async function removeRemote() {
    setBusy(true);
    const result = await deleteRemotePortfolioItem(pendingDelete.id);
    setBusy(false);
    if (result.ok) {
      refresh();
      setPendingDelete(null);
      setMessage("Portfolio item removed.");
    } else setMessage("Could not remove this item. Try again.");
  }
  const save = saveRemote;
  const remove = removeRemote;
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2 className="text-xl font-semibold">{t("Portfolio")}</h2>
        {allowed && (
          <Button
            onClick={() => {
              setEditor({ mode: "add", item: null });
              setMessage("");
            }}
          >
            {t("Add portfolio item")}
          </Button>
        )}
      </div>
      {message && <p role="status">{message}</p>}
      {loadFailed && (
        <p role="alert">
          {t("Could not load the portfolio. Try again later.")}
        </p>
      )}
      <PortfolioGallery
        items={items}
        isOwner={allowed}
        onSelectItem={setSelected}
        onEditItem={
          allowed
            ? (item) => {
                setEditor({ mode: "edit", item });
                setMessage("");
              }
            : undefined
        }
        onDeleteItem={allowed ? setPendingDelete : undefined}
      />
      <PortfolioItemModal
        open={Boolean(selected)}
        item={selected}
        onClose={() => setSelected(null)}
      />
      <Modal
        open={Boolean(allowed && editor)}
        onClose={() => setEditor(null)}
        title={t(
          editor?.mode === "edit"
            ? t("Edit portfolio item")
            : t("Add portfolio item"),
        )}
        closeOnBackdrop
      >
        {allowed && editor && (
          <>
            <PortfolioItemForm
              key={editor.item?.id ?? "new"}
              mode={editor.mode}
              initialItem={editor.item}
              studentId={studentId}
              onCancel={() => setEditor(null)}
              onSave={save}
              remote={remote}
              saving={busy}
            />
            {message && <p role="status">{message}</p>}
          </>
        )}
      </Modal>
      <Modal
        open={Boolean(allowed && pendingDelete)}
        onClose={() => setPendingDelete(null)}
        title={t("Delete portfolio item?")}
        description={t(
          remote
            ? "Remove “{value0}” from this profile?"
            : "Remove “{value0}” from this profile? This is a simulated browser-session change.",
          { value0: pendingDelete?.title ?? "" },
        )}
        actions={
          <>
            <Button variant="outline" onClick={() => setPendingDelete(null)}>
              {t("Cancel")}
            </Button>
            <Button onClick={remove} disabled={busy}>
              {t("Delete")}
            </Button>
          </>
        }
      >
        {message && <p role="status">{message}</p>}
      </Modal>
    </div>
  );
}
