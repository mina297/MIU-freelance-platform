import { useEffect, useId, useRef, useState } from "react";
import { Check, Plus } from "lucide-react";
import { useLanguage } from "../../../i18n/LanguageContext.js";
import { getProfileCompletion } from "../freelancerSettingsModel.js";

export default function ProfileCompletion({ profile, account, onSelectField }) {
  const { t } = useLanguage();
  const { fields, percentage } = getProfileCompletion(profile, account);
  const next = fields.find((field) => !field.complete);
  const [open, setOpen] = useState(false);
  const timer = useRef();
  const trigger = useRef();
  const panelId = useId();
  useEffect(() => () => clearTimeout(timer.current), []);
  function closeLater() {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setOpen(false), 150);
  }
  function choose(field) {
    setOpen(false);
    onSelectField(field);
  }
  return (
    <section
      id="account-completion"
      className="settings-completion-card settings-anchor"
      tabIndex={-1}
      aria-labelledby="account-completion-heading"
      onMouseEnter={() => {
        clearTimeout(timer.current);
        setOpen(true);
      }}
      onMouseLeave={(event) => {
        if (!event.currentTarget.contains(document.activeElement)) closeLater();
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) closeLater();
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          clearTimeout(timer.current);
          setOpen(false);
          trigger.current?.focus();
          event.stopPropagation();
        }
      }}
    >
      <div className="settings-completion-card__heading">
        <h3 id="account-completion-heading">
          <button
            ref={trigger}
            type="button"
            aria-expanded={open}
            aria-controls={panelId}
            onClick={() => {
              clearTimeout(timer.current);
              setOpen((value) => !value);
            }}
          >
            {t("Profile completion")}{" "}
            <span>{t("{value0}% Complete", { value0: percentage })}</span>
          </button>
        </h3>
        {next && (
          <button
            type="button"
            className="settings-completion-card__next"
            onClick={() => choose(next)}
          >
            <Plus size={16} aria-hidden="true" />
            {t(next.action)} (+{next.weight}%)
          </button>
        )}
      </div>
      <progress
        value={percentage}
        max="100"
        aria-label={t("Profile completion")}
      />
      <p>
        {t(
          "Based on saved profile fields. Portfolio changes save independently.",
        )}
      </p>
      <div
        id={panelId}
        hidden={!open}
        className="settings-completion-details"
        role="region"
        aria-label={t("Profile completion details")}
      >
        <p>{t("Completed and remaining profile details")}</p>
        <ul>
          {fields.map((field) => (
            <li key={field.target} data-complete={field.complete}>
              {field.complete ? (
                <>
                  <Check size={16} aria-hidden="true" />
                  <span>{t(field.label)}</span>
                  <small>{t("Completed")}</small>
                </>
              ) : (
                <button type="button" onClick={() => choose(field)}>
                  <Plus size={16} aria-hidden="true" />
                  <span>{t(field.label)}</span>
                  <small>
                    {t("Missing")} · +{field.weight}%
                  </small>
                </button>
              )}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
