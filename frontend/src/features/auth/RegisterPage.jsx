import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useLanguage } from "../../i18n/LanguageContext.js";
import { useAuth } from "../../hooks/useAuth.js";
import { PUBLIC_REGISTRATION_ROLES, ROLES } from "./session.js";
import AuthForm from "./AuthForm.jsx";
import RoleSelectionPage from "./RoleSelectionPage.jsx";
import RegistrationSuccess from "./RegistrationSuccess.jsx";
import { getRegistrationDestination } from "./navigation.js";
import {
  API_REGISTRATION_COUNTRIES,
  REGISTRATION_NOTICE,
} from "./registrationApi.js";
import { publicDestinations } from "../../app/publicDestinations.js";
const termsLinks = {
  "{terms}": ["Terms of Service", publicDestinations.terms],
  "{agreement}": [
    "User Agreement",
    `${publicDestinations.terms}#user-agreement`,
  ],
  "{privacy}": ["Privacy Policy", publicDestinations.privacy],
};
export default function RegisterPage() {
  const { t } = useLanguage();
  const { register } = useAuth();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [createdAccount, setCreatedAccount] = useState(null);
  const role = params.get("role");
  if (!PUBLIC_REGISTRATION_ROLES.includes(role)) return <RoleSelectionPage />;
  if (createdAccount?.role === role)
    return <RegistrationSuccess email={createdAccount.email} role={role} />;
  const countries = API_REGISTRATION_COUNTRIES;
  const terms = t(
    "Yes, I understand and agree to the {terms}, including the {agreement} and {privacy}.",
  ).split(/(\{terms\}|\{agreement\}|\{privacy\})/);
  return (
    <AuthForm
      key={role}
      wide
      pillSubmit
      title={t("Join as a {value0}", {
        value0: role === ROLES.STUDENT ? "student" : "client",
      })}
      submitLabel={t("Create account")}
      pendingLabel="Creating account…"
      notice={REGISTRATION_NOTICE}
      initialValues={{
        country: "Egypt",
        emailSubscription: true,
        acceptTerms: false,
      }}
      fields={[
        {
          name: "firstName",
          label: "First name",
          autoComplete: "given-name",
          maxLength: 100,
        },
        {
          name: "lastName",
          label: "Last name",
          autoComplete: "family-name",
          maxLength: 100,
        },
        {
          name: "email",
          label: role === ROLES.STUDENT ? "University Email" : "Email",
          type: "email",
          maxLength: 254,
          autoComplete: "email",
          hint:
            role === ROLES.STUDENT
              ? "Use your university email ending in @miuegypt.edu.eg."
              : undefined,
        },
        {
          name: "password",
          label: "Password",
          type: "password",
          autoComplete: "new-password",
          maxLength: 128,
          revealPassword: true,
          hint: "8–128 characters, including a letter and a number.",
        },
        {
          name: "confirmPassword",
          label: "Confirm password",
          maxLength: 128,
          type: "password",
          autoComplete: "new-password",
          revealPassword: true,
        },
        {
          name: "country",
          label: "Country",
          options: countries.map((country) => ({
            value: country,
            label: country,
          })),
        },
        {
          name: "emailSubscription",
          label: "Send me helpful emails to find rewarding work and job leads.",
          type: "checkbox",
          required: false,
        },
        {
          name: "acceptTerms",
          label: terms.map((part) => {
            const link = termsLinks[part];
            return link ? (
              <Link
                key={part}
                to={link[1]}
                target="_blank"
                rel="noopener noreferrer"
              >
                {t(link[0])}
              </Link>
            ) : (
              part
            );
          }),
          type: "checkbox",
          hint: "Required to create an account. Policy content is a preview.",
        },
      ]}
      onSubmit={async (values) => {
        const result = await register({ ...values, role });
        if (result.ok && result.requiresSignIn)
          setCreatedAccount({ ...result.user, role });
        else if (result.ok)
          navigate(getRegistrationDestination(result.user), { replace: true });
        return result;
      }}
    >
      <p>
        {t("Already a member?")}{" "}
        <Link to={`/login?role=${role}`}>{t("Sign in")}</Link>
      </p>
    </AuthForm>
  );
}
