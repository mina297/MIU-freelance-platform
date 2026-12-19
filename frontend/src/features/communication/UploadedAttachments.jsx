import { useEffect, useState } from "react";
import { useLanguage } from "../../i18n/LanguageContext.js";
import Input from "../../components/ui/Input.jsx";
import Button from "../../components/ui/Button.jsx";
import { communicationApi, communicationError } from "./api.js";
export function AttachmentLinks({ items = [] }) {
  const { t } = useLanguage();
  return items.length ? <ul className="order-workspace__samples" aria-label={t("Attachments")}>{items.map(item => <li key={item.id}>
    <a href={item.downloadUrl} download>{item.filename}</a>
  </li>)}</ul> : null;
}
export default function UploadedAttachments({ orderId, files, setFiles, disabled }) {
  const { t } = useLanguage();
  const [error, setError] = useState(null);
  // Recover this owner's staged uploads after a reload or an ambiguous response.
  useEffect(() => {
    const controller = new AbortController();
    void communicationApi.uploads(orderId, controller.signal).then(result => {
      if (controller.signal.aborted) return;
      if (!result.ok) return setError(communicationError(result));
      setFiles(current => current.length ? current : result.data.data.map(attachment => ({ key: attachment.id, file: { name: attachment.filename }, phase: "ready", attachment })));
    });
    return () => controller.abort();
  }, [orderId, setFiles]);
  async function upload(item) {
    setFiles(current => current.map(value => value.key === item.key ? { ...value, phase: "uploading" } : value));
    const result = await communicationApi.upload(orderId, item.file, item.key);
    setFiles(current => current.map(value => value.key === item.key ? { ...value, phase: result.ok ? "ready" : "error", attachment: result.data?.data, failureStatus: result.status } : value));
    if (!result.ok) setError(communicationError(result));
  }
  function select(event) {
    const selected = [...event.target.files]; event.target.value = "";
    if (files.length + selected.length > 3) return setError("Choose up to three attachments.");
    if (selected.some(file => !file.size || file.size > 10 * 1024 * 1024)) return setError("Choose a file up to 10 MB.");
    const added = selected.map(file => ({ file, key: crypto.randomUUID(), phase: "uploading" }));
    setError(null); setFiles(current => [...current, ...added]); added.forEach(item => void upload(item));
  }
  async function remove(item) {
    if (!item.attachment && (item.failureStatus === 0 || item.failureStatus >= 500)) {
      const resolved = await communicationApi.upload(orderId, item.file, item.key);
      if (!resolved.ok) return setError(communicationError(resolved));
      item = { ...item, attachment: resolved.data.data };
    }
    if (item.attachment) {
      const result = await communicationApi.removeUpload(orderId, item.attachment.id);
      if (!result.ok) return setError(communicationError(result));
    }
    setFiles(current => current.filter(value => value.key !== item.key));
  }
  return <fieldset className="order-workspace__attachments" disabled={disabled}>
    <legend>{t("Attachments (optional)")}</legend>
    <Input label="Choose attachments" type="file" multiple accept="image/png,image/jpeg,image/webp,application/pdf,text/plain" onChange={select} disabled={disabled || files.some(item => item.phase === "uploading")} />
    <p>{t("Up to three files, 10 MB each. Files are private to this order's participants.")}</p>
    {error && <p role="alert">{t(error)}</p>}
    <ul className="order-workspace__samples">{files.map(item => <li key={item.key}>{item.file.name}{" "}
      {item.phase === "uploading" ? t("Uploading…") : <>
        {item.phase === "error" && <Button type="button" variant="ghost" onClick={() => void upload(item)}>{t("Try again")}</Button>}
        <Button type="button" variant="ghost" onClick={() => void remove(item)}>{t("Remove")}</Button>
      </>}
    </li>)}</ul>
  </fieldset>;
}
