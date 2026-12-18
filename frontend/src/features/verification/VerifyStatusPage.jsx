import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useLanguage } from "../../i18n/LanguageContext.js";
import { useAuth } from "../../hooks/useAuth.js";
import Button from "../../components/ui/Button.jsx";
import Card from "../../components/ui/Card.jsx";
import ErrorState from "../../components/feedback/ErrorState.jsx";
import LoadingState from "../../components/feedback/LoadingState.jsx";
import { verificationApi } from "./verificationApi.js";
import { DOCUMENT_LABEL, SHARED_WITH_APPLICANT, statusView } from "./verificationModel.js";
import { PageHeading, SimulationNotice, StatusBadge, formatWhen } from "./VerificationParts.jsx";
import "./verification.css";

const DASHBOARD = { student: "/student/dashboard", client: "/client/dashboard" };

const HEADLINE = {
  NOT_SUBMITTED: "You have not submitted anything yet",
  PENDING: "A reviewer is checking your submission",
  ESCALATED: "A senior reviewer is checking your submission",
  RESUBMISSION_REQUESTED: "Please submit again",
  REJECTED: "Your submission was not accepted",
  APPROVED: "Your account is verified",
};

const DETAIL = {
  NOT_SUBMITTED: "Start verification to open restricted actions.",
  PENDING: "You do not need to do anything. The result appears here after the review.",
  ESCALATED: "The case needs a second decision. The result appears here when it is made.",
  RESUBMISSION_REQUESTED: "The reviewer asked for a new submission. Read the reason below, then submit again.",
  REJECTED: "You cannot submit again unless a reviewer asks you to. Contact support if you think this is a mistake.",
  APPROVED: "Restricted actions open as each part of the platform turns on this check. This approval does not state MIU affiliation.",
};

export default function VerifyStatusPage({ api = verificationApi }) {
  const { t, locale } = useLanguage();
  const { session } = useAuth();
  const heading = useRef(null);
  const [load, setLoad] = useState({ phase: "loading" });
  const [refreshing, setRefreshing] = useState(false);

  const fetchStatus = useCallback(
    async (signal, { quiet = false } = {}) => {
      if (quiet) setRefreshing(true);
      else setLoad({ phase: "loading" });
      const result = await api.me({ signal });
      if (signal?.aborted) return;
      setRefreshing(false);
      if (!result.ok) return setLoad({ phase: "error", failure: result });
      setLoad({ phase: "ready", me: result.data.data });
    },
    [api],
  );

  useEffect(() => {
    const controller = new AbortController();
    void fetchStatus(controller.signal);
    return () => controller.abort();
  }, [fetchStatus]);

  useEffect(() => {
    if (load.phase !== "loading") heading.current?.focus();
  }, [load.phase]);

  const me = load.me;
  const status = me?.status;
  const shownReason = me && SHARED_WITH_APPLICANT.has(status) && me.decisionReason;
  const unavailable = load.phase === "error" && load.failure.kind === "unavailable";
  const attempts = me ? [...me.attempts].reverse() : [];

  return (
    <main className="verification">
      <div className="verification__container">
        <PageHeading headingRef={heading} eyebrow={t("Identity verification")} title={t("Verification status")} />
        <SimulationNotice />

        {load.phase === "loading" && <LoadingState message={t("Loading your verification status…")} />}

        {load.phase === "error" && (
          <ErrorState
            announce
            title={t(unavailable ? "Verification is not available yet" : "We could not load your status")}
            description={t(
              unavailable
                ? "This feature is not turned on in this environment. The rest of the app works as usual."
                : "Check your connection and try again.",
            )}
            retryLabel={t("Try again")}
            onRetry={() => void fetchStatus()}
          />
        )}

        {load.phase === "ready" && (
          <>
            <Card as="section" className="verification__card verification__status" aria-labelledby="status-headline">
              <StatusBadge status={status} />
              <h2 id="status-headline">{t(HEADLINE[status] ?? HEADLINE.NOT_SUBMITTED)}</h2>
              <p>{t(DETAIL[status] ?? DETAIL.NOT_SUBMITTED)}</p>
              {shownReason && (
                <blockquote className="verification__reason">
                  <span className="verification__label">{t("Reviewer's reason")}</span>
                  {me.decisionReason}
                </blockquote>
              )}
              <div className="verification__actions">
                {me.canSubmit && (
                  <Link className="miu-button miu-button--primary verification__button" to="/verify">
                    {t(status === "NOT_SUBMITTED" ? "Start verification" : "Submit again")}
                  </Link>
                )}
                {status === "REJECTED" && (
                  <Link className="miu-button miu-button--outline verification__button" to="/support/contact">
                    {t("Contact support")}
                  </Link>
                )}
                {status === "APPROVED" && (
                  <Link className="miu-button miu-button--primary verification__button" to={DASHBOARD[session?.user?.role] ?? "/"}>
                    {t("Go to your dashboard")}
                  </Link>
                )}
                <Button variant="ghost" loading={refreshing} onClick={() => void fetchStatus(undefined, { quiet: true })}>
                  {t("Refresh status")}
                </Button>
              </div>
            </Card>

            <Card as="section" className="verification__card" aria-labelledby="status-attempts">
              <h2 id="status-attempts">{t("Your attempts")}</h2>
              {attempts.length === 0 ? (
                <p>{t("No attempts yet.")}</p>
              ) : (
                <ol className="verification__timeline">
                  {attempts.map((attempt) => (
                    <li key={attempt.attempt}>
                      <p className="verification__strong">
                        {t("Attempt {n}", { n: attempt.attempt })} · {t(statusView(attempt.status).label)}
                      </p>
                      <p className="verification__label">
                        {t(DOCUMENT_LABEL[attempt.documentType] ?? "Document")} · {t("Submitted")} {formatWhen(attempt.submittedAt, locale)}
                        {attempt.reviewedAt ? ` · ${t("Reviewed")} ${formatWhen(attempt.reviewedAt, locale)}` : ""}
                      </p>
                    </li>
                  ))}
                </ol>
              )}
              {me.documentPath?.provisional && (
                <p className="verification__aside">
                  <strong>{t("Temporary path.")}</strong>{" "}
                  {t("How MIU-connected and external clients are told apart is not decided yet, so every client is asked for a government-issued ID for now. This does not classify you.")}
                </p>
              )}
            </Card>
          </>
        )}
      </div>
    </main>
  );
}
