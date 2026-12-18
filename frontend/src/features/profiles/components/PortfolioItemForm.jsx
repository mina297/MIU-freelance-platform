import { useLanguage } from "../../../i18n/LanguageContext.js";
import { useState } from "react";
import { validatePortfolioItem } from "../utils/validatePortfolioItem.js";
import FileUploadField from "./FileUploadField.jsx";
import {
  PORTFOLIO_IMAGE_MAX_BYTES,
  PORTFOLIO_IMAGE_TYPES,
} from "../utils/remotePortfolio.js";

const CATEGORY_OPTIONS = [
  "Branding",
  "Digital Design",
  "Illustration",
  "Packaging",
  "Web Development",
  "UI Design",
  "Other",
];

function emptyForm() {
  return {
    title: "",
    category: "Web Development",
    monthLabel: "",
    summary: "",
    description: "",
    toolsText: "",
    imageSrc: "",
    imageAlt: "",
    imageFile: null,
  };
}

function itemToForm(item) {
  return {
    title: item.title ?? "",
    category: item.category ?? "Other",
    monthLabel: item.monthLabel ?? "",
    summary: item.summary ?? "",
    description: item.description ?? "",
    toolsText: Array.isArray(item.tools) ? item.tools.join(", ") : "",
    imageSrc: item.imageSrc ?? "",
    imageAlt: item.imageAlt ?? "",
    imageFile: item.imageFile ?? null,
  };
}

/**
 * Add / edit portfolio item form (owner-only simulated workflow).
 * Remount with a React `key` when switching add/edit targets.
 *
 * @param {{
 *   mode: 'add' | 'edit',
 *   initialItem?: object | null,
 *   studentId: string,
 *   onCancel: () => void,
 *   onSave: (item: object) => void,
 * }} props
 */
export default function PortfolioItemForm({
  mode,
  initialItem = null,
  studentId,
  onCancel,
  onSave,
  remote = false,
  saving = false,
}) {
  const { t } = useLanguage();

  const [form, setForm] = useState(() =>
    initialItem ? itemToForm(initialItem) : emptyForm(),
  );
  const [errors, setErrors] = useState({});
  const [status, setStatus] = useState("idle");

  function update(key, value) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  const uploadValue = form.imageSrc
    ? [
        {
          id: "current-preview",
          name: form.imageAlt || "Current portfolio image",
          previewUrl: form.imageSrc,
        },
      ]
    : [];

  function handleSubmit(event) {
    event.preventDefault();
    const nextErrors = validatePortfolioItem(form);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      setStatus("error");
      return;
    }

    setStatus("saving");
    {
      const tools = form.toolsText
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean);
      const now = new Date();
      const fallbackMonth = now
        .toLocaleString("en-US", { month: "short", year: "numeric" })
        .toUpperCase();

      const item = {
        id:
          mode === "edit" && initialItem?.id
            ? initialItem.id
            : `portfolio_sim_${studentId}_${Date.now()}`,
        studentId,
        title: form.title.trim(),
        category: form.category.trim(),
        completedAt:
          mode === "edit" && initialItem?.completedAt
            ? initialItem.completedAt
            : now.toISOString().slice(0, 10),
        monthLabel: form.monthLabel.trim() || fallbackMonth,
        summary: form.summary.trim(),
        description: form.description.trim() || form.summary.trim(),
        tools,
        imageSrc: form.imageSrc || null,
        imageCleared: !form.imageSrc,
        imageAlt: form.imageAlt.trim() || `Preview for ${form.title.trim()}`,
        imageFile: form.imageFile,
        simulated: !remote,
      };
      onSave(item);
      setStatus("idle");
    }
  }

  return (
    <form
      className="space-y-4 rounded-panel border border-border-soft bg-[var(--theme-surface,#fff)] p-5 shadow-[var(--shadow-panel)]"
      onSubmit={handleSubmit}
      noValidate
    >
      <div>
        {!remote && (
          <p className="text-xs font-semibold uppercase tracking-wide text-[var(--theme-accent,var(--color-miu-red))]">
            {t("Simulated Phase 1 workflow")}
          </p>
        )}
        <h3 className="mt-1 text-lg font-semibold text-miu-black">
          {mode === "edit" ? t("Edit portfolio item") : t("Add portfolio item")}
        </h3>
        {remote ? (
          <p className="mt-1 text-sm text-ink-secondary">
            {t(
              "Saved to your account. Visitors see it when your profile is published.",
            )}
          </p>
        ) : (
          <p className="mt-1 text-sm text-ink-secondary">
            {t("Changes save to this browser session for")}{" "}
            <span className="font-medium text-miu-black">{studentId}</span>{" "}
            {t("only.")}
          </p>
        )}
      </div>

      <Field
        id="pf-title"
        label={t("Title")}
        value={form.title}
        error={t(errors.title)}
        onChange={(v) => update("title", v)}
      />

      <div className="space-y-2">
        <label
          htmlFor="pf-category"
          className="text-sm font-semibold text-miu-black"
        >
          {t("Category")}
        </label>
        <select
          id="pf-category"
          value={form.category}
          onChange={(e) => update("category", e.target.value)}
          className="h-11 w-full rounded-lg border border-border-soft px-3 text-sm"
        >
          {CATEGORY_OPTIONS.map((opt) => (
            <option key={opt} value={opt}>
              {opt}
            </option>
          ))}
        </select>
        {errors.category ? (
          <p
            className="text-sm text-[var(--theme-danger-text,var(--color-danger))]"
            role="alert"
          >
            {errors.category}
          </p>
        ) : null}
      </div>

      <Field
        id="pf-month"
        label={t("Month label (optional)")}
        value={form.monthLabel}
        error={t(errors.monthLabel)}
        onChange={(v) => update("monthLabel", v)}
        placeholder={t("e.g. OCT 2026")}
      />

      <TextArea
        id="pf-summary"
        label={t("Summary")}
        value={form.summary}
        error={t(errors.summary)}
        onChange={(v) => update("summary", v)}
        rows={3}
      />

      <TextArea
        id="pf-description"
        label={t("Longer description (optional)")}
        value={form.description}
        onChange={(v) => update("description", v)}
        rows={4}
      />

      <Field
        id="pf-tools"
        label={t("Tools (comma-separated, optional)")}
        value={form.toolsText}
        onChange={(v) => update("toolsText", v)}
      />

      <FileUploadField
        label={t("Portfolio image (optional)")}
        hint={
          remote
            ? "PNG, JPG or WebP · max 5 MB"
            : "PNG, JPG, WebP, or SVG · max 2 MB · simulated preview only"
        }
        accept={remote ? PORTFOLIO_IMAGE_TYPES.join(",") : "image/*"}
        maxFiles={1}
        maxBytes={remote ? PORTFOLIO_IMAGE_MAX_BYTES : 2_000_000}
        imagesOnly
        value={uploadValue}
        error={t(errors.imageSrc)}
        onChange={(files) => {
          const next = files[0];
          if (!next) {
            update("imageSrc", "");
            update("imageFile", null);
            return;
          }
          if (remote && !PORTFOLIO_IMAGE_TYPES.includes(next.file?.type)) {
            setErrors((prev) => ({
              ...prev,
              imageSrc: "Choose a PNG, JPG or WebP image.",
            }));
            return;
          }
          update("imageFile", next.file ?? null);
          update("imageSrc", next.previewUrl || "");
          if (!form.imageAlt.trim()) {
            update(
              "imageAlt",
              form.title.trim() || next.name || "Portfolio preview",
            );
          }
          setErrors((prev) => {
            const copy = { ...prev };
            delete copy.imageSrc;
            return copy;
          });
        }}
      />

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <button
          type="button"
          onClick={onCancel}
          className="h-11 rounded-full border border-border-soft px-5 text-sm font-semibold"
          disabled={status === "saving" || saving}
        >
          {t("Cancel")}
        </button>
        <button
          type="submit"
          className="h-11 rounded-full bg-miu-red px-5 text-sm font-semibold text-white hover:bg-miu-red-dark disabled:opacity-60"
          disabled={status === "saving" || saving}
        >
          {status === "saving" || saving ? t("Saving…") : t("Save item")}
        </button>
      </div>
    </form>
  );
}

function Field({ id, label, value, onChange, error, placeholder }) {
  const { t } = useLanguage();

  return (
    <div className="space-y-2">
      <label htmlFor={id} className="text-sm font-semibold text-miu-black">
        {t(label)}
      </label>
      <input
        id={id}
        value={value}
        placeholder={t(placeholder)}
        onChange={(e) => onChange(e.target.value)}
        className="h-11 w-full rounded-lg border border-border-soft px-3 text-sm"
      />
      {error ? (
        <p
          className="text-sm text-[var(--theme-danger-text,var(--color-danger))]"
          role="alert"
        >
          {t(error)}
        </p>
      ) : null}
    </div>
  );
}

function TextArea({ id, label, value, onChange, error, rows = 3 }) {
  const { t } = useLanguage();

  return (
    <div className="space-y-2">
      <label htmlFor={id} className="text-sm font-semibold text-miu-black">
        {t(label)}
      </label>
      <textarea
        id={id}
        rows={rows}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-lg border border-border-soft px-3 py-2 text-sm"
      />
      {error ? (
        <p
          className="text-sm text-[var(--theme-danger-text,var(--color-danger))]"
          role="alert"
        >
          {t(error)}
        </p>
      ) : null}
    </div>
  );
}
