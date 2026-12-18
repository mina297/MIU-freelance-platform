import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useLanguage } from "../../i18n/LanguageContext.js";
import { useAuth } from "../../hooks/useAuth.js";
import AuthForm from "./AuthForm.jsx";

export default function ResetPasswordPage() {
  const { t } = useLanguage();
  const { resetPassword } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [token, setToken] = useState(
    () => new URLSearchParams(location.hash.slice(1)).get("token") ?? "",
  );
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (location.hash) navigate("/reset-password", { replace: true });
  }, [location.hash, navigate]);
  if (done || !/^[a-f0-9]{64}$/.test(token))
    return (
      <div className="auth-page">
        <section className="auth-card">
          <h1>{t("Reset password")}</h1>
          <p role="status">
            {t(
              done
                ? "Password updated. Sign in with your new password."
                : "This reset link is invalid or expired. Request a new one.",
            )}
          </p>
          <Link to={done ? "/login" : "/forgot-password"}>
            {t(done ? "Back to sign in" : "Forgot password")}
          </Link>
        </section>
      </div>
    );
  return (
    <AuthForm
      title={t("Reset password")}
      submitLabel={t("Reset password")}
      pendingLabel="Resetting…"
      disableWhileSubmitting
      notice="Use your email reset link within 15 minutes. Each link works once."
      fields={[
        {
          name: "password",
          label: "New password",
          type: "password",
          autoComplete: "new-password",
          maxLength: 128,
          revealPassword: true,
          hint: "8–128 characters, including a letter and a number.",
        },
        {
          name: "confirmPassword",
          label: "Confirm password",
          type: "password",
          autoComplete: "new-password",
          maxLength: 128,
          revealPassword: true,
        },
      ]}
      onSubmit={async (values) => {
        const result = await resetPassword({
          token,
          password: values.password,
          confirmPassword: values.confirmPassword,
        });
        if (result.ok) {
          setToken("");
          setDone(true);
        }
        return result;
      }}
    >
      <Link to="/login">{t("Back to sign in")}</Link>
    </AuthForm>
  );
}
