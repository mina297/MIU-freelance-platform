import { useLanguage } from "../../i18n/LanguageContext.js";
import {
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  createAuthSubmission,
  submitButtonDisabled,
} from "./authSubmission.js";
import { ArrowRight, Eye, EyeOff } from "lucide-react";
import CountryDropdown from "./CountryDropdown.jsx";
import "./authForm.css";

/** Feature-local presentation; callers own validation and account operations. */
export default function AuthForm({
  title,
  fields,
  initialValues = {},
  submitLabel,
  onSubmit,
  afterSubmit,
  children,
  wide = false,
  pillSubmit = false,
  intro,
  focusTitle = false,
  pendingLabel = "Please wait…",
  disableWhileSubmitting = false,
  submissionController,
  successCooldownSeconds = 0,
  notice = "Local demo · Accounts stay in this browser until site data is cleared. Sign in again after refresh. Use test details only.",
}) {
  const { t } = useLanguage();

  const id = useId();
  const [values, setValues] = useState(initialValues);
  const [submission] = useState(
    () => submissionController ?? createAuthSubmission({ successCooldownSeconds }),
  );
  const feedback = useSyncExternalStore(
    submission.subscribe,
    submission.getSnapshot,
    submission.getSnapshot,
  );
  const { errors, message, remainingSeconds } = feedback;
  const submitting = feedback.pending;
  const [visiblePasswords, setVisiblePasswords] = useState({});
  const titleRef = useRef(null);
  useEffect(() => {
    if (focusTitle) titleRef.current?.focus({ preventScroll: true });
  }, [focusTitle]);
  async function submit(event) {
    event.preventDefault();
    setVisiblePasswords({});
    const result = await submission.submit(onSubmit, values);
    if (result.ignored) return;
    setValues((current) => ({
      ...current,
      password: "",
      currentPassword: "",
      confirmPassword: "",
    }));
  }
  return (
    <div className="auth-page">
      <section
        className={wide ? "auth-card auth-card--wide" : "auth-card"}
        aria-labelledby={`${id}-title`}
      >
        <p className="auth-eyebrow">{t("MIU Freelance")}</p>
        <h1
          id={`${id}-title`}
          ref={titleRef}
          tabIndex={focusTitle ? -1 : undefined}
        >
          {title}
        </h1>
        {intro}
        <form
          noValidate
          onSubmit={submit}
          className="auth-fields"
          aria-busy={submitting}
        >
          {fields.map(
            ({
              name,
              label,
              type = "text",
              autoComplete,
              hint,
              options,
              required = true,
              revealPassword,
              maxLength,
            }) => {
              const fieldId = `${id}-${name}`;
              const checkbox = type === "checkbox";
              const visible = Boolean(visiblePasswords[name]);
              const fieldProps = {
                id: fieldId,
                name,
                required,
                autoComplete,
                maxLength,
                disabled: submitting,
                "aria-invalid": Boolean(errors[name]),
                "aria-describedby":
                  [
                    hint && `${fieldId}-hint`,
                    errors[name] && `${fieldId}-error`,
                  ]
                    .filter(Boolean)
                    .join(" ") || undefined,
                onChange: (event) => {
                  const value = checkbox
                    ? event.target.checked
                    : event.target.value;
                  setValues((current) => ({ ...current, [name]: value }));
                },
              };
              const labelContent = typeof label === "string" ? t(label) : label;
              const input = (
                <input
                  {...fieldProps}
                  className="auth-input"
                  type={visible ? "text" : type}
                  value={values[name] || ""}
                  autoCapitalize={type === "password" ? "none" : undefined}
                  spellCheck={type === "password" ? false : undefined}
                />
              );
              return (
                <div key={name} className="auth-field">
                  {!checkbox && (
                    <label id={`${fieldId}-label`} htmlFor={fieldId}>
                      {labelContent}
                    </label>
                  )}
                  {checkbox ? (
                    <div className="auth-consent">
                      <input
                        {...fieldProps}
                        type="checkbox"
                        checked={Boolean(values[name])}
                      />
                      <label htmlFor={fieldId}>{labelContent}</label>
                    </div>
                  ) : options ? (
                    <CountryDropdown
                      id={fieldId}
                      disabled={submitting}
                      aria-invalid={fieldProps["aria-invalid"]}
                      aria-describedby={fieldProps["aria-describedby"]}
                      options={options}
                      value={values[name] || ""}
                      onChange={(value) =>
                        setValues((current) => ({ ...current, [name]: value }))
                      }
                    />
                  ) : revealPassword ? (
                    <div className="auth-password">
                      {input}
                      <button
                        type="button"
                        disabled={submitting}
                        aria-controls={fieldId}
                        aria-label={t(
                          visible ? "Hide {value0}" : "Show {value0}",
                          { value0: labelContent },
                        )}
                        onClick={() =>
                          setVisiblePasswords((current) => ({
                            ...current,
                            [name]: !visible,
                          }))
                        }
                      >
                        {visible ? (
                          <Eye size={18} aria-hidden="true" />
                        ) : (
                          <EyeOff size={18} aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  ) : (
                    input
                  )}
                  {hint && (
                    <p id={`${id}-${name}-hint`} className="auth-hint">
                      {t(hint)}
                    </p>
                  )}
                  {errors[name] && (
                    <p
                      id={`${id}-${name}-error`}
                      className="auth-error"
                      role="alert"
                    >
                      {t(errors[name])}
                    </p>
                  )}
                </div>
              );
            },
          )}
          {errors.form && (
            <p role="alert" className="auth-feedback auth-error">
              {t(errors.form)}
            </p>
          )}
          {message && (
            <p role="status" className="auth-feedback">
              {t(message)}
            </p>
          )}
          {remainingSeconds > 0 && (
            <p className="auth-feedback" aria-live="off">
              {t("Try again in {value0} seconds.", {
                value0: remainingSeconds,
              })}
            </p>
          )}
          <button
            type="submit"
            disabled={submitButtonDisabled(feedback, disableWhileSubmitting)}
            aria-disabled={submitting || remainingSeconds > 0}
            className={
              pillSubmit ? "auth-submit auth-submit--pill" : "auth-submit"
            }
          >
            {submitting ? t(pendingLabel) : t(submitLabel)}
            {pillSubmit && <ArrowRight size={22} aria-hidden="true" />}
          </button>
          {afterSubmit}
        </form>
        <div className="auth-links">{children}</div>
        <p className="auth-prototype-note">{t(notice)}</p>
      </section>
    </div>
  );
}
