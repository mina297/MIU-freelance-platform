import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useLanguage } from "../../i18n/LanguageContext.js";
import { useAuth } from "../../hooks/useAuth.js";
import Button from "../../components/ui/Button.jsx";
import Card from "../../components/ui/Card.jsx";
import Checkbox from "../../components/ui/Checkbox.jsx";
import Select from "../../components/ui/Select.jsx";
import ErrorState from "../../components/feedback/ErrorState.jsx";
import LoadingState from "../../components/feedback/LoadingState.jsx";
import { verificationApi } from "./verificationApi.js";
import {
  DOCUMENT_LABEL,
  submitErrorKey,
  verifyEntry,
} from "./verificationModel.js";
import { PageHeading, SimulationNotice } from "./VerificationParts.jsx";
import "./verification.css";

const DASHBOARD = {
  student: "/student/dashboard",
  client: "/client/dashboard",
};

export default function VerifyPage({ api = verificationApi }) {
  const { t } = useLanguage();
  const { session, refreshSession } = useAuth();
  const navigate = useNavigate();
  const heading = useRef(null);
  const [load, setLoad] = useState({ phase: "loading" });
  const [consent, setConsent] = useState(false);
  const [inFrame, setInFrame] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [failure, setFailure] = useState(null);
  const [affiliation, setAffiliation] = useState("");

  const fetchStatus = useCallback(
    (signal) =>
      api.me({ signal }).then((result) => {
        if (signal?.aborted) return;
        if (!result.ok) return setLoad({ phase: "error", failure: result });
        const me = result.data.data;
        const entry = verifyEntry(me);
        if (entry === "waiting" || entry === "status") {
          navigate("/verify/pending", { replace: true });
          return;
        }
        setLoad({ phase: entry, me });
      }),
    [api, navigate],
  );

  useEffect(() => {
    const controller = new AbortController();
    void fetchStatus(controller.signal);
    return () => controller.abort();
  }, [fetchStatus]);

  function reloadStatus() {
    setLoad({ phase: "loading" });
    void fetchStatus();
  }

  useEffect(() => {
    if (load.phase !== "loading") heading.current?.focus();
  }, [load.phase]);

  async function submit(event) {
    event.preventDefault();
    const errors = {};
    if (!consent) errors.consent = "Accept the consent to continue.";
    if (!inFrame)
      errors.inFrame = "Confirm that your face and your ID are both in view.";
    if (session.user?.role === "client" && !affiliation)
      errors.affiliation = "Choose your connection to MIU.";
    setFieldErrors(errors);
    if (Object.keys(errors).length) return;
    setSubmitting(true);
    setFailure(null);
    const result = await api.submit({
      documentType:
        session.user?.role === "client"
          ? affiliation === "MIU"
            ? "MIU_ID"
            : "GOVERNMENT_ID"
          : load.me.requiredDocumentType,
      ...(session.user?.role === "client"
        ? { clientAffiliation: affiliation }
        : {}),
    });
    setSubmitting(false);
    if (result.ok) {
      void refreshSession?.();
      navigate("/verify/pending");
      return;
    }
    if (
      result.code === "ALREADY_VERIFIED" ||
      result.code === "RESUBMISSION_NOT_REQUESTED"
    ) {
      reloadStatus();
      return;
    }
    setFailure(result);
  }

  const unavailable =
    load.phase === "error" && load.failure.kind === "unavailable";
  const document = load.me
    ? DOCUMENT_LABEL[
        session.user?.role === "client" && affiliation === "MIU"
          ? "MIU_ID"
          : load.me.requiredDocumentType
      ]
    : null;
  const provisional = load.me?.documentPath?.provisional === true;
  const submitError = failure ? submitErrorKey(failure) : null;
  const fatal = failure && failure.kind === "unavailable";

  return (
    <main className="verification">
      <div className="verification__container">
        <PageHeading
          headingRef={heading}
          eyebrow={t("Identity verification")}
          title={t("Verify your identity")}
          intro={t(
            "A reviewer from the Verification Committee checks your submission. Restricted actions open once you are approved.",
          )}
        />
        <SimulationNotice />

        {load.phase === "loading" && (
          <LoadingState message={t("Loading your verification status…")} />
        )}

        {load.phase === "error" && (
          <ErrorState
            announce
            title={t(
              unavailable
                ? "Verification is not available yet"
                : "We could not load your status",
            )}
            description={t(
              unavailable
                ? "This feature is not turned on in this environment. The rest of the app works as usual."
                : "Check your connection and try again.",
            )}
            retryLabel={t("Try again")}
            onRetry={reloadStatus}
          />
        )}

        {load.phase === "approved" && (
          <Card
            as="section"
            className="verification__card"
            aria-labelledby="verify-approved"
          >
            <h2 id="verify-approved">{t("Your account is verified")}</h2>
            <p>{t("You have nothing to submit.")}</p>
            <Link
              className="verification__link"
              to={DASHBOARD[session?.user?.role] ?? "/"}
            >
              {t("Go to your dashboard")}
            </Link>
          </Card>
        )}

        {load.phase === "form" && (
          <form className="verification__grid" onSubmit={submit} noValidate>
            <Card
              as="section"
              className="verification__card"
              aria-labelledby="verify-before"
            >
              <h2 id="verify-before">{t("Before you start")}</h2>
              {load.me.policy && (
                <p>
                  {t(
                    "Up to 3 total attempts. Further resubmission requests go to senior review. Evidence is deleted 30 days after the final decision.",
                  )}
                </p>
              )}
              {session.user?.role === "client" && (
                <>
                  <Select
                    label="Your connection to MIU"
                    value={affiliation}
                    onChange={(event) => setAffiliation(event.target.value)}
                    required
                    error={fieldErrors.affiliation}
                    disabled={submitting}
                  >
                    <option value="">
                      {t("Choose your connection to MIU.")}
                    </option>
                    <option value="MIU">{t("I am connected to MIU")}</option>
                    <option value="EXTERNAL">{t("I am outside MIU")}</option>
                  </Select>
                  <p className="verification__aside">
                    {t(
                      "This is your declaration. It does not automatically prove MIU affiliation.",
                    )}
                  </p>
                </>
              )}
              <p className="verification__label">{t("Document to show")}</p>
              <p className="verification__strong">{t(document)}</p>
              <p>
                {t(
                  "Hold the document next to your face so both fit in one view. Use even light and keep all four edges visible.",
                )}
              </p>
              {provisional && (
                <p className="verification__aside">
                  <strong>{t("Temporary path.")}</strong>{" "}
                  {t(
                    "How MIU-connected and external clients are told apart is not decided yet, so every client is asked for a government-issued ID for now. This does not classify you.",
                  )}
                </p>
              )}
              <Checkbox
                label="I agree that a reviewer sees my name, role, document type and the simulated result for this review only."
                checked={consent}
                onChange={(event) => setConsent(event.target.checked)}
                error={fieldErrors.consent}
              />
            </Card>

            <Card
              as="section"
              className="verification__card"
              aria-labelledby="verify-capture"
            >
              <div className="verification__row">
                <h2 id="verify-capture">
                  {t("Show your face and ID together")}
                </h2>
                <span className="verification__tag">{t("SIMULATED")}</span>
              </div>
              <div
                className="verification__frame"
                role="img"
                aria-label={t(
                  "Placeholder frame with a face outline and a card outline. No camera is used.",
                )}
              >
                <svg viewBox="0 0 420 220" fill="none" aria-hidden="true">
                  <ellipse cx="135" cy="105" rx="58" ry="74" />
                  <rect x="224" y="76" width="150" height="96" rx="10" />
                  <path d="M244 104h54M244 124h86M244 144h40" />
                </svg>
                <span>{t("Placeholder frame. No camera is used.")}</span>
              </div>
              <Checkbox
                label="My face and my ID are both inside the frame."
                checked={inFrame}
                onChange={(event) => setInFrame(event.target.checked)}
                error={fieldErrors.inFrame}
              />
              {submitError && (
                <p className="verification__error" role="alert">
                  {t(submitError)}
                </p>
              )}
              <div className="verification__actions">
                <Button type="submit" loading={submitting} disabled={fatal}>
                  {t(failure && !fatal ? "Try again" : "Submit for review")}
                </Button>
                <Link className="verification__link" to="/verify/pending">
                  {t("View status")}
                </Link>
              </div>
            </Card>
          </form>
        )}
      </div>
    </main>
  );
}
