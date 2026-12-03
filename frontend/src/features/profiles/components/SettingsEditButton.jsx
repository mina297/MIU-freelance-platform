import { Pencil } from "lucide-react";
import { useLanguage } from "../../../i18n/LanguageContext.js";

export default function SettingsEditButton({ label, onClick, className = "" }) {
  const { t } = useLanguage();
  return (
    <button
      type="button"
      className={`settings-edit-button ${className}`}
      onClick={onClick}
      aria-label={t("Edit {value0}", { value0: t(label) })}
    >
      <Pencil size={19} aria-hidden="true" />
    </button>
  );
}
