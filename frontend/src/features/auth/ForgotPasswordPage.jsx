import { useLanguage } from "../../i18n/LanguageContext.js";
import { Link } from "react-router-dom";
import { useAuth } from "../../hooks/useAuth.js";
import AuthForm from "./AuthForm.jsx";

export default function ForgotPasswordPage() {
  const { t } = useLanguage();

  const { forgotPassword } = useAuth();
  return (
    <AuthForm
      title={t("Forgot password")}
      submitLabel={t("Continue")}
      pendingLabel="Sending…"
      disableWhileSubmitting
      successCooldownSeconds={60}
      notice="Request a secure password reset link by email."
      fields={[
        {
          name: "email",
          label: "Email",
          type: "email",
          autoComplete: "email",
          maxLength: 254,
        },
      ]}
      onSubmit={(values) => forgotPassword(values.email)}
    >
      <p>
        <Link to="/login">{t("Back to sign in")}</Link>
      </p>
    </AuthForm>
  );
}
