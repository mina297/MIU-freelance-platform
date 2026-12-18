import { useLanguage } from "../../i18n/LanguageContext.js";
import { useState } from "react";
import {
  Link,
  useLocation,
  useNavigate,
  useSearchParams,
} from "react-router-dom";
import { useAuth } from "../../hooks/useAuth.js";
import AuthForm from "./AuthForm.jsx";
import GoogleAuthButton from "./GoogleAuthButton.jsx";
import { PUBLIC_REGISTRATION_ROLES } from "./session.js";
import { getLoginDestination } from "./navigation.js";
import { routeConfig } from "../../app/routeConfig.js";
import { LOGIN_NOTICE } from "./authApi.js";

export default function LoginPage() {
  const { t } = useLanguage();

  const { login, googleSignIn } = useAuth();
  const [googleMessage, setGoogleMessage] = useState("");
  const navigate = useNavigate();
  const { state } = useLocation();
  const [params] = useSearchParams();
  const selectedRole = params.get("role");
  const role = PUBLIC_REGISTRATION_ROLES.includes(selectedRole)
    ? selectedRole
    : undefined;
  return (
    <AuthForm
      wide
      pillSubmit
      title={t("Sign in")}
      submitLabel={t("Sign in")}
      pendingLabel="Signing in…"
      notice={LOGIN_NOTICE}
      afterSubmit={
        <>
          <p className="text-sm">
            <Link
              className="underline focus-visible:outline-2"
              to="/forgot-password"
            >
              {t("Forgot Password?")}
            </Link>
          </p>
          <GoogleAuthButton
            label="Sign in with Google"
            message={googleMessage}
            onCredential={async (credential) => {
              setGoogleMessage("");
              const result = await googleSignIn(credential);
              if (result.ok && result.user)
                navigate(
                  getLoginDestination(result.user, state?.from, routeConfig),
                  { replace: true },
                );
              else if (result.needsRegistration)
                setGoogleMessage(
                  "No account exists for this Google account yet. Create one from Sign up.",
                );
              else if (!result.cancelled)
                setGoogleMessage(
                  result.errors?.form ??
                    "Google sign-in is unavailable. Use the email form.",
                );
            }}
          />
        </>
      }
      fields={[
        {
          name: "email",
          label: "Email",
          type: "email",
          autoComplete: "username",
          maxLength: 254,
        },
        {
          name: "password",
          label: "Password",
          type: "password",
          autoComplete: "current-password",
          maxLength: 128,
          revealPassword: true,
        },
      ]}
      onSubmit={async (values) => {
        const result = await login(values);
        if (result.ok)
          navigate(getLoginDestination(result.user, state?.from, routeConfig), {
            replace: true,
          });
        return result;
      }}
    >
      <p>
        {t("New here?")}{" "}
        <Link to={role ? `/register?role=${role}` : "/register/role"}>
          {t("Create an account")}
        </Link>
      </p>
    </AuthForm>
  );
}
