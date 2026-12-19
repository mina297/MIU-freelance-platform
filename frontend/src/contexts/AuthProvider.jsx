import { useEffect, useState, useSyncExternalStore } from "react";
import { AuthContext } from "./AuthContext.js";
import { registerAccount } from "../features/auth/registrationApi.js";
import { createServerSession } from "../features/auth/serverSession.js";
import {
  securityRequest,
  requestPasswordRecovery,
  resetSavedPassword,
} from "../features/auth/securityApi.js";
import SessionFeedback from "../features/auth/SessionFeedback.jsx";
import { clearLegacyAccountData } from "../features/auth/clearLegacyAccountData.js";
import {
  syncProfileSession,
  preloadProfileHref,
} from "../features/profiles/utils/profilePreload.js";
import SaveNoticeHost from "../features/profiles/components/SaveNoticeHost.jsx";
import { createAccountPreferences } from "../features/profiles/utils/accountPreferences.js";
import { LanguageContext, useLanguage } from "../i18n/LanguageContext.js";
import { ThemeContext, useTheme } from "../theme/ThemeContext.js";
import { notificationStore } from "../features/communication/notificationStore.js";

const unavailable = () => ({
  ok: false,
  errors: { form: "This account operation is not available yet." },
});
export default function AuthProvider({ children }) {
  const language = useLanguage();
  const theme = useTheme();
  const [preferences] = useState(() =>
    createAccountPreferences({
      initial: { language: language.language, appearance: theme.appearance },
      apply: (value) => {
        language.setLanguage(value.language);
        theme.setAppearance(value.appearance);
      },
    }),
  );
  const [server] = useState(() =>
    createServerSession({
      onStateChange: (state) => {
        syncProfileSession(state);
        notificationStore.connect(state.source === "server" && state.phase === "ready" ? state.session.user?.id ?? null : null);
        preferences.connect(
          state.source === "server" &&
            state.phase === "ready" &&
            ["student", "client"].includes(state.session.user?.role)
            ? state.session.user.id
            : null,
        );
      },
    }),
  );
  const preferenceState = useSyncExternalStore(
    preferences.subscribe,
    preferences.getSnapshot,
    preferences.getSnapshot,
  );
  const auth = useSyncExternalStore(
    server.subscribe,
    server.getSnapshot,
    server.getSnapshot,
  );
  useEffect(() => {
    clearLegacyAccountData();
    void server.restore();
    const refresh = () => {
      if (document.visibilityState === "visible") void server.restore();
    };
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    const preload = (event) => {
      const link = event.target.closest?.("a[href]");
      if (link) preloadProfileHref(link.href, window.location.origin);
    };
    document.addEventListener("pointerover", preload);
    document.addEventListener("focusin", preload);
    return () => {
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
      document.removeEventListener("pointerover", preload);
      document.removeEventListener("focusin", preload);
    };
  }, [server]);
  const securityMutation = async (path, values) => {
    const result = await securityRequest(path, values);
    if (result.ok) await server.revalidateAfterSecurityChange();
    return result;
  };
  return (
    <LanguageContext.Provider
      value={{
        ...language,
        setLanguage: (value, options) =>
          options?.persist === false
            ? preferences.preview({ language: value })
            : void preferences.change({ language: value }),
      }}
    >
      <ThemeContext.Provider
        value={{
          ...theme,
          setAppearance: (value, options) =>
            options?.persist === false
              ? preferences.preview({ appearance: value })
              : void preferences.change({ appearance: value }),
          toggleTheme: () => {
            const current = preferences.getValues().appearance;
            void preferences.change({
              appearance:
                (current === "system" ? theme.theme : current) === "dark"
                  ? "light"
                  : "dark",
            });
          },
        }}
      >
        <AuthContext.Provider
          value={{
            session: auth.session,
            sessionPhase: auth.phase,
            sessionSource: auth.source,
            refreshSession: server.restore,
            syncPreferences: preferences.accept,
            accountInformation: auth.accountInformation,
            registrationSettings: { countries: ["Egypt"], audit: [] },
            listAccounts: () => [],
            accountAudit: [],
            updateAccountStatus: unavailable,
            addRegistrationCountry: unavailable,
            startDemoSession: unavailable,
            registerGoogle: unavailable,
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
              return created;
            },
            login: server.login,
            googleSignIn: server.googleSignIn,
            googleRegister: server.googleRegister,
            forgotPassword: requestPasswordRecovery,
            resetPassword: async (values) => {
              const result = await resetSavedPassword(values);
              if (result.ok) await server.revalidateAfterSecurityChange();
              return result;
            },
            changeOwnPassword: (values) =>
              securityMutation("/users/me/password", values),
            listSessions: () => securityRequest("/users/me/sessions"),
            revokeAllSessions: () =>
              securityMutation("/users/me/sessions/revoke", {}),
            logout: () => server.logout(),
            expireSession: () => server.logout(true),
          }}
        >
          <SessionFeedback
            message={auth.error ?? preferenceState.error}
            onRetry={() => {
              if (auth.error) void server.retry();
              else void preferences.retry();
            }}
          />
          {children}
          <SaveNoticeHost />
        </AuthContext.Provider>
      </ThemeContext.Provider>
    </LanguageContext.Provider>
  );
}
