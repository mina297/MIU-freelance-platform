import { useEffect, useRef, useState } from "react";
import { useLanguage } from "../../i18n/LanguageContext.js";
import { GOOGLE_CLIENT_ID, loadGoogleIdentity } from "./googleIdentity.js";

/**
 * Real Google button when a client ID and handler exist; otherwise the
 * prototype notice. The handler receives Google's ID-token credential, which
 * only the backend may verify and trust.
 */
export default function GoogleAuthButton({
  label,
  onClick,
  onCredential,
  clientId = GOOGLE_CLIENT_ID,
  mode = "signin",
  message,
}) {
  const { t } = useLanguage();
  const [showNotice, setShowNotice] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const target = useRef(null);
  const handler = useRef(onCredential);
  useEffect(() => {
    handler.current = onCredential;
  });
  const enabled = Boolean(clientId && onCredential);

  useEffect(() => {
    if (!enabled) return undefined;
    let cancelled = false;
    loadGoogleIdentity()
      .then((google) => {
        if (cancelled || !target.current) return;
        google.accounts.id.initialize({
          client_id: clientId,
          callback: (response) => handler.current?.(response.credential),
          ux_mode: "popup",
        });
        target.current.replaceChildren();
        google.accounts.id.renderButton(target.current, {
          theme: "outline",
          size: "large",
          shape: "pill",
          text: mode === "signup" ? "signup_with" : "signin_with",
          width: Math.min(400, Math.floor(target.current.clientWidth) || 360),
        });
      })
      .catch(() => !cancelled && setLoadFailed(true));
    return () => {
      cancelled = true;
    };
  }, [enabled, clientId, mode]);

  if (enabled)
    return (
      <div className="auth-google">
        {/* Google's own button sits invisibly over a form-styled face so clicks use the
            official, verified Google flow while the control matches the form. */}
        <div className="auth-google-control">
          <span className="auth-google-face" aria-hidden="true">
            <svg width="18" height="18" viewBox="0 0 48 48" focusable="false">
              <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.2C12.4 13.6 17.7 9.5 24 9.5z" />
              <path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.2 5.5-4.7 7.2l7.5 5.8c4.4-4.1 7-10.1 7-17.5z" />
              <path fill="#FBBC05" d="M10.5 28.6c-.5-1.5-.8-3-.8-4.6s.3-3.1.8-4.6l-7.9-6.2C.9 16.4 0 20.1 0 24s.9 7.6 2.6 10.8l7.9-6.2z" />
              <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.5-5.8c-2.1 1.4-4.8 2.3-8.4 2.3-6.3 0-11.6-4.1-13.5-9.9l-7.9 6.2C6.5 42.6 14.6 48 24 48z" />
            </svg>
            {t(label)}
          </span>
          <div ref={target} className="auth-google-hit" />
        </div>
        {(loadFailed || message) && (
          <p role="alert" className="auth-error">
            {t(
              loadFailed
                ? "Google sign-in could not load. Use the email form."
                : message,
            )}
          </p>
        )}
      </div>
    );

  return (
    <div className="auth-google">
      <button type="button" onClick={onClick ?? (() => setShowNotice(true))}>
        {t(label)}
      </button>
      <p role="status" className="auth-hint">
        {showNotice
          ? t(
              "Google authentication is unavailable in this prototype. Use the email form with test details.",
            )
          : t("Prototype preview")}
      </p>
    </div>
  );
}
