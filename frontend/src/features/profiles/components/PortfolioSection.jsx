import { useLanguage } from "../../../i18n/LanguageContext.js";
import { useCallback, useContext, useEffect, useState, useRef } from "react";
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
  getCachedPortfolio,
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
    remote
      ? (getCachedPortfolio(studentId, allowed) ?? [])
      : getResolvedPortfolioItems(studentId),
  );
  const [busy, setBusy] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [selected, setSelected] = useState(null);
  const [editor, setEditor] = useState(null);
  const [pendingDelete, setPendingDelete] = useState(null);
  const [message, setMessage] = useState("");
  const [messageFailed, setMessageFailed] = useState(false);
  const [retry, setRetry] = useState(null);
  const mutation = useRef(0);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const loadRemote = useCallback(async () => {
    const revision = mutation.current;
    const result = allowed
      ? await fetchOwnPortfolio(studentId)
      : await fetchPublicPortfolio(studentId);
    if (!mounted.current || revision !== mutation.current || result.cancelled)
      return;
    setLoadFailed(!result.ok);
    if (result.ok) setItems(result.items);
    else if ([401, 403, 404].includes(result.status)) {
      setItems([]);
      setSelected(null);
    }
  }, [allowed, studentId]);
  useEffect(() => {
    if (!remote) return undefined;
    let active = true;
    const revision = mutation.current;
    (allowed
      ? fetchOwnPortfolio(studentId)
      : fetchPublicPortfolio(studentId)
    ).then((result) => {
      if (!active || revision !== mutation.current || result.cancelled) return;
      setLoadFailed(!result.ok);
      if (result.ok) setItems(result.items);
      else if ([401, 403, 404].includes(result.status)) {
        setItems([]);
        setSelected(null);
      }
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
    if (busy) return;
    const previous = items;
    const draft = editor;
    const existingId = draft?.mode === "edit" ? draft.item.id : undefined;
    mutation.current++;
    setBusy(true);
    setMessageFailed(false);
    setRetry(null);
    setItems((current) =>
      existingId
        ? current.map((row) => (row.id === existingId ? item : row))
        : [...current, item],
    );
    setEditor(null);
    setMessage(t("Saving…"));
    const result = await savePortfolioItem(item, {
      existingId,
    });
    if (!mounted.current) return;
    setBusy(false);
    if (result.ok) {
      setItems((current) =>
        current.map((row) =>
          row.id === item.id ? { ...row, id: result.id } : row,
        ),
      );
      refresh();
      setEditor(null);
      setMessage("Portfolio item saved to your account.");
      return;
    }
    setItems(previous);
    setSelected((current) => (current?.id === item.id ? null : current));
    setEditor(
      draft?.mode === "edit" ? { ...draft, item } : { mode: "add", item },
    );
    setMessageFailed(true);
    if (result.imageFailed) {
      // Metadata already exists: retry its image instead of creating a duplicate.
      setEditor({ mode: "edit", item: { ...item, id: result.id } });
      refresh();
    }
    setMessage(
      Object.values(result.errors ?? {})[0] ??
        "Could not save this portfolio item. Try again.",
    );
  }
  async function removeRemote(target = pendingDelete) {
    if (busy || !target) return;
    const previous = items;
    mutation.current++;
    setBusy(true);
    setItems((current) => current.filter((item) => item.id !== target.id));
    setPendingDelete(null);
    setMessage(t("Saving…"));
    setMessageFailed(false);
    setRetry(null);
    const result = await deleteRemotePortfolioItem(target.id);
    if (!mounted.current) return;
    setBusy(false);
    if (result.ok) {
      refresh();
      setPendingDelete(null);
      setMessage("Portfolio item removed.");
    } else {
      setItems(previous);
      setMessageFailed(true);
      setMessage(t("Could not remove this item. Try again."));
      setRetry(() => () => void removeRemote(target));
    }
  }
  const save = saveRemote;
  const remove = () => removeRemote();
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2 className="text-xl font-semibold">{t("Portfolio")}</h2>
        {allowed && (
          <Button
            disabled={busy}
            onClick={() => {
              setEditor({ mode: "add", item: null });
              setMessage("");
            }}
          >
            {t("Add portfolio item")}
          </Button>
        )}
      </div>
      {message && (
        <p role={messageFailed ? "alert" : "status"}>
          {t(message)}{" "}
          {retry && (
            <Button variant="outline" onClick={retry}>
              {t("Retry")}
            </Button>
          )}
        </p>
      )}
      {loadFailed && (
        <p role="alert">
          {t("Could not load the portfolio. Try again later.")}
        </p>
      )}
      <PortfolioGallery
        items={items}
        isOwner={allowed && !busy}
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
        onClose={() => {
          if (!busy) setEditor(null);
        }}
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
              onCancel={() => {
                if (!busy) setEditor(null);
              }}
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
        onClose={() => {
          if (!busy) setPendingDelete(null);
        }}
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
