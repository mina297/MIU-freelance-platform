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

const unavailable = () => ({
  ok: false,
  errors: { form: "This account operation is not available yet." },
});
export default function AuthProvider({ children }) {
  const [server] = useState(() =>
    createServerSession({ onStateChange: syncProfileSession }),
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
    <AuthContext.Provider
      value={{
        session: auth.session,
        sessionPhase: auth.phase,
        sessionSource: auth.source,
        refreshSession: server.restore,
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
        message={auth.error}
        onRetry={() => {
          void server.retry();
        }}
      />
      {children}
    </AuthContext.Provider>
  );
}
