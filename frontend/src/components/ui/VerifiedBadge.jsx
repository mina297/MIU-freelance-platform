import { BadgeCheck, Building2 } from "lucide-react";
import { useLanguage } from "../../i18n/LanguageContext.js";
import "./foundation.css";

/**
 * One trust badge used everywhere a person or company is shown.
 * Students: registration requires an @miuegypt.edu.eg address, so every
 * student account is an MIU student. Companies: only approved accounts.
 */
export default function VerifiedBadge({ kind = "student", compact = false }) {
  const { t } = useLanguage();
  const company = kind === "company";
  const Icon = company ? Building2 : BadgeCheck;
  const label = company ? t("Verified company") : t("MIU student");
  return (
    <span
      className={`miu-verified miu-verified--${kind}${compact ? " miu-verified--compact" : ""}`}
      title={label}
    >
      <Icon size={compact ? 13 : 14} aria-hidden="true" />
      {compact ? <span className="sr-only">{label}</span> : label}
    </span>
  );
}
