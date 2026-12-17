import { useEffect, useReducer, useState, useSyncExternalStore } from "react";
import { mockUsers } from "../data/fixtures/users.js";
import { INITIAL_SESSION } from "../features/auth/session.js";
import { AuthContext } from "./AuthContext.js";
import { createLocalAuthStore } from "../features/auth/localAuthStore.js";
import { registerAccount } from "../features/auth/registrationApi.js";
import { createServerSession } from "../features/auth/serverSession.js";
import SessionFeedback from "../features/auth/SessionFeedback.jsx";
import { createRegistrationProfile } from "../features/profiles/registrationProfiles.js";
import { savedWorkspacePreferences } from "../features/profiles/freelancerSettingsModel.js";
import { useTheme } from "../theme/ThemeContext.js";
import { useLanguage } from "../i18n/LanguageContext.js";

export default function AuthProvider({ children }) {
  const [server] = useState(() =>
    createServerSession({ onAuthenticated: createRegistrationProfile }),
  );
  const auth = useSyncExternalStore(
    server.subscribe,
    server.getSnapshot,
    server.getSnapshot,
  );
  const { session } = auth;
  const previewSession = auth.source === "preview" ? session : INITIAL_SESSION;
  const unavailable = () => ({
    ok: false,
    errors: {
      form: "Account security changes for saved accounts are not available yet.",
    },
  });
  const { setAppearance } = useTheme();
  const { setLanguage } = useLanguage();
  useEffect(() => {
    void server.restore();
    const refresh = () => {
      if (document.visibilityState === "visible") void server.restore();
    };
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [server]);
  const ownerId =
    session.status === "authenticated" && session.user?.role === "student"
      ? session.user.id
      : null;
  useEffect(() => {
    if (!ownerId) return;
    const preferences = savedWorkspacePreferences(ownerId);
    if (preferences) {
      setAppearance?.(preferences.appearance);
      setLanguage(preferences.language);
    }
  }, [ownerId, setAppearance, setLanguage]);
  const [accounts] = useState(() => createLocalAuthStore(mockUsers));
  const [, refreshAccounts] = useReducer((value) => value + 1, 0);
  const [registrationSettings, setRegistrationSettings] = useState(
    accounts.getRegistrationSettings,
  );
  return (
    <AuthContext.Provider
      value={{
        session,
        sessionPhase: auth.phase,
        sessionSource: auth.source,
        refreshSession: server.restore,
        accountInformation:
          auth.source === "server"
            ? auth.accountInformation
            : accounts.getOwnAccountInformation(previewSession),
        listAccounts: () => accounts.listUsers(previewSession),
        accountAudit: accounts.getAudit(previewSession),
        updateAccountStatus: (values) => {
          if (auth.source !== "preview") return unavailable();
          const result = accounts.updateAccountStatus(previewSession, values);
          if (result.ok) refreshAccounts();
          return result;
        },
        registrationSettings,
        addRegistrationCountry: (values) => {
          if (auth.source !== "preview") return unavailable();
          const result = accounts.addRegistrationCountry(
            previewSession,
            values,
          );
          if (result.ok)
            setRegistrationSettings(accounts.getRegistrationSettings());
          return result;
        },
        startDemoSession: (userId) =>
          server.preview(async () => ({
            ok: true,
            user: accounts.findUser(userId),
          })),
        register: async (values) => {
          const created = await registerAccount(values);
          if (!created.ok) return created;
          const signedIn = await server.login({
            email: created.user.email,
            password: values.password,
          });
          if (signedIn.ok && signedIn.user.id === created.user.id)
            return signedIn;
          if (signedIn.ok) await server.logout();
          // Account creation succeeded even if the separate session request failed.
          // Do not retry registration or ask the user to create the account again.
          return created;
        },
        registerGoogle: (values) =>
          server.preview(() => accounts.registerGoogle(values)),
        login: server.login,
        forgotPassword: unavailable,
        resetPassword: unavailable,
        changeOwnPassword: (values) =>
          auth.source === "preview"
            ? accounts.changeOwnPassword(previewSession, values)
            : unavailable(),
        logout: () => server.logout(),
        expireSession: () => server.logout(true),
      }}
    >
      <SessionFeedback
        message={auth.error}
        onRetry={() => {
          void server.retry();
        }}
      />
      {children}
    </AuthContext.Provider>
  );
}
