import { ShieldAlert } from "lucide-react";
import { useLanguage } from "../../i18n/LanguageContext.js";
import Badge from "../../components/ui/Badge.jsx";
import { statusView } from "./verificationModel.js";
import "./verification.css";

/** Said on every verification screen: nothing here is a real identity check. */
export function SimulationNotice() {
  const { t } = useLanguage();
  return (
    <p className="verification__notice" role="note">
      <ShieldAlert aria-hidden="true" size={20} />
      <span>
        <strong>{t("Simulation.")}</strong>{" "}
        {t(
          "No camera is used and no ID or image is collected or stored. This does not verify your identity or prove MIU affiliation.",
        )}
      </span>
    </p>
  );
}

export function StatusBadge({ status }) {
  const { t } = useLanguage();
  const view = statusView(status);
  return <Badge variant={view.badge}>{t(view.label)}</Badge>;
}

export function formatWhen(value, locale) {
  if (typeof value !== "string") return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  try {
    return new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

export function PageHeading({ eyebrow, title, intro, headingRef }) {
  return (
    <header className="verification__heading">
      {eyebrow && <p className="verification__eyebrow">{eyebrow}</p>}
      <h1 ref={headingRef} tabIndex={-1}>
        {title}
      </h1>
      {intro && <p className="verification__intro">{intro}</p>}
    </header>
  );
}
