import { useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { useLanguage } from "../../i18n/LanguageContext.js";

export default function RegistrationSuccess({ email, role }) {
  const { t } = useLanguage();
  const heading = useRef(null);
  useEffect(() => {
    heading.current?.focus();
  }, []);
  return (
    <div className="auth-page">
      <section
        className="auth-card auth-card--wide auth-registration-success"
        aria-labelledby="registration-success-title"
      >
        <p className="auth-eyebrow">{t("MIU Freelance")}</p>
        <h1 id="registration-success-title" ref={heading} tabIndex={-1}>
          {t("Account created")}
        </h1>
        <p role="status">{t("Your account has been saved.")}</p>
        <p>
          <bdi>{email}</bdi>
        </p>
        <p>{t("Sign in to continue.")}</p>
        <p>
          {t(
            "Automatic sign-in could not be completed. Your account is already saved.",
          )}
        </p>
        <div className="auth-links">
          <Link
            to={
              role === "student" || role === "client"
                ? `/login?role=${role}`
                : "/login"
            }
          >
            {t("Sign in")}
          </Link>
          <Link to="/">{t("Back to home")}</Link>
        </div>
      </section>
    </div>
  );
}
