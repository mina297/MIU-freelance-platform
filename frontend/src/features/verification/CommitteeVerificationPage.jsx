import { useCallback, useEffect, useRef, useState } from "react";
import { useLanguage } from "../../i18n/LanguageContext.js";
import Button from "../../components/ui/Button.jsx";
import Card from "../../components/ui/Card.jsx";
import RadioGroup from "../../components/ui/RadioGroup.jsx";
import Textarea from "../../components/ui/Textarea.jsx";
import Badge from "../../components/ui/Badge.jsx";
import EmptyState from "../../components/feedback/EmptyState.jsx";
import ErrorState from "../../components/feedback/ErrorState.jsx";
import LoadingState from "../../components/feedback/LoadingState.jsx";
import { verificationApi } from "./verificationApi.js";
import {
  CASE_STATUS_LABEL,
  DOCUMENT_LABEL,
  REASON_MAX,
  REVIEW_OUTCOMES,
  SHARED_WITH_APPLICANT,
  SIGNAL_LABEL,
  SIGNAL_VALUE,
  caseStatusBadge,
  decisionErrorKey,
  parseCaseSummary,
  statusView,
  validateDecision,
  formatWhen,
} from "./verificationModel.js";
import { PageHeading, SimulationNotice } from "./VerificationParts.jsx";
import "./verification.css";

const ROLE_LABEL = { STUDENT: "Student", CLIENT: "Client" };

// The list item carries only a server summary such as "Identity verification, attempt 2
// (MIU_STUDENT_ID, simulated evidence)". Show it in the viewer's language; fall back to a
// plain label if the text ever has another shape.
function caseTitle(item, t) {
  const parsed = parseCaseSummary(item.summary);
  if (!parsed) return t("Verification case");
  return `${t("Attempt {n}", { n: parsed.attempt })} · ${t(DOCUMENT_LABEL[parsed.documentType] ?? "Document")}`;
}

function Detail({ api, caseId, onDecided }) {
  const { t, locale } = useLanguage();
  const [load, setLoad] = useState({ phase: "loading" });
  const [outcome, setOutcome] = useState("");
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState(null);
  const [done, setDone] = useState(false);

  const fetchDetail = useCallback(
    (signal) => api.detail(caseId, { signal }).then((result) => {
      if (signal?.aborted) return;
      if (!result.ok) return setLoad({ phase: "error", failure: result });
      setLoad({ phase: "ready", detail: result.data.data });
    }),
    [api, caseId],
  );

  useEffect(() => {
    const controller = new AbortController();
    void fetchDetail(controller.signal);
    return () => controller.abort();
  }, [fetchDetail]);

  function reloadDetail() {
    setLoad({ phase: "loading" });
    setFailure(null);
    setDone(false);
    void fetchDetail();
  }

  async function submit(event) {
    event.preventDefault();
    const found = validateDecision({ outcome, reason });
    setErrors(found);
    if (Object.keys(found).length) return;
    setSaving(true);
    setFailure(null);
    const result = await api.decide(caseId, { outcome, reason: reason.trim() });
    setSaving(false);
    if (!result.ok) return setFailure(result);
    onDecided();
    await fetchDetail();
    setDone(true);
  }

  if (load.phase === "loading") return <LoadingState message={t("Loading the case…")} />;
  if (load.phase === "error") {
    return (
      <ErrorState
        announce
        headingLevel={3}
        title={t(load.failure.kind === "notFound" ? "This case is not available" : "We could not load this case")}
        description={t(
          load.failure.kind === "notFound"
            ? "It may have been reassigned. Choose another case."
            : "Check your connection and try again.",
        )}
        retryLabel={t("Try again")}
        onRetry={load.failure.kind === "notFound" ? undefined : reloadDetail}
      />
    );
  }

  const { detail } = load;
  const v = detail.verification;
  const canDecide = detail.caseStatus === "ASSIGNED" && v.status === "PENDING";
  const sharedWithApplicant = SHARED_WITH_APPLICANT.has(outcome);
  const message = failure ? decisionErrorKey(failure) : null;

  return (
    <div className="verification__detail">
      <div className="verification__row">
        <div>
          <h2 id="case-heading">{v.applicant.name}</h2>
          <p className="verification__label">
            {t(ROLE_LABEL[v.applicant.role] ?? "Applicant")} · {t(DOCUMENT_LABEL[v.documentType] ?? "Document")} ·{" "}
            {t("Attempt {n}", { n: v.attempt })} · {formatWhen(v.submittedAt, locale)}
          </p>
        </div>
        {detail.simulated && <span className="verification__tag">{t("SIMULATED EVIDENCE")}</span>}
      </div>

      <div className="verification__panels">
        <section aria-labelledby="signals-heading" className="verification__panel">
          <h3 id="signals-heading">{t("Automated checks")}</h3>
          {v.evidence.redacted && <p>{t("Evidence was deleted under the 30-day retention policy.")}</p>}
          <dl className="verification__signals">
            {Object.entries(SIGNAL_LABEL).map(([key, label]) => (
              <div key={key}>
                <dt>{t(label)}</dt>
                <dd>{t(SIGNAL_VALUE[v.evidence.signals?.[key]] ?? "Not available")}</dd>
              </div>
            ))}
          </dl>
          <p className="verification__label">
            {t(
              detail.simulated
                ? "Simulated capture. No real document, face or biometric data exists, and no result here is a verified fact."
                : "Reported by the connected provider. A person makes the decision.",
            )}
          </p>
          <p className="verification__label">
            {t(v.evidence.faceAndDocumentInFrame ? "The applicant confirmed face and ID were in the frame." : "The applicant did not confirm the framing.")}
          </p>
        </section>

        <section aria-labelledby="history-heading" className="verification__panel">
          <h3 id="history-heading">{t("Earlier attempts")}</h3>
          {v.previousAttempts.length === 0 ? (
            <p>{t("This is the first attempt.")}</p>
          ) : (
            <ul className="verification__plain">
              {v.previousAttempts.map((a) => (
                <li key={a.attempt}>
                  <strong>{t("Attempt {n}", { n: a.attempt })}</strong> · {t(statusView(a.status).label)}
                  {a.decisionReason ? <span className="verification__label"> — {a.decisionReason}</span> : null}
                </li>
              ))}
            </ul>
          )}
          <p className="verification__label">{t("Affiliation is not established by this review.")}</p>
          {v.affiliation?.declared && <p className="verification__label">{t(v.affiliation.declared === "MIU" ? "Client declares a connection to MIU" : "Client declares no connection to MIU")}</p>}
          {v.documentPath?.provisional && (
            <p className="verification__label">
              {t("Client path is temporary: every client is asked for a government-issued ID until the affiliation method is decided.")}
            </p>
          )}
        </section>
      </div>

      {canDecide ? (
        <form className="verification__decision" onSubmit={submit} noValidate>
          {v.attempt >= 3 && <p>{t("Requesting another submission on attempt 3 escalates this case to senior review.")}</p>}
          <RadioGroup
            label="Decision"
            name="outcome"
            required
            value={outcome}
            error={errors.outcome}
            onChange={(event) => setOutcome(event.target.value)}
            options={REVIEW_OUTCOMES.map((o) => ({ value: o.value, label: t(o.label) }))}
          />
          <Textarea
            id="decision-reason"
            label="Reason"
            required
            maxLength={REASON_MAX}
            value={reason}
            error={errors.reason}
            helperText={sharedWithApplicant ? "The applicant will see this reason." : "Recorded in the audit log."}
            onChange={(event) => setReason(event.target.value)}
          />
          <p className="verification__label" aria-live="polite">
            {reason.length} / {REASON_MAX}
          </p>
          {message && (
            <p className="verification__error" role="alert">
              {t(message)}{" "}
              {failure.kind === "conflict" && (
                <button type="button" className="verification__inline" onClick={reloadDetail}>
                  {t("Reload case")}
                </button>
              )}
            </p>
          )}
          <div className="verification__actions">
            <Button type="submit" loading={saving}>
              {t(failure && failure.kind === "network" ? "Try again" : "Record decision")}
            </Button>
            <span className="verification__label">{t("Opening this case and your decision are recorded in the audit log.")}</span>
          </div>
        </form>
      ) : (
        <p className="verification__aside" role="status">
          {done && <strong>{t("Decision recorded.")} </strong>}
          {t(
            detail.caseStatus === "ESCALATED"
              ? "Waiting for the Super Admin. No further action is possible here."
              : "This case has been decided. No further action is needed.",
          )}
        </p>
      )}
    </div>
  );
}

export default function CommitteeVerificationPage({ api = verificationApi }) {
  const { t, locale } = useLanguage();
  const heading = useRef(null);
  const [queue, setQueue] = useState({ phase: "loading" });
  const [selected, setSelected] = useState(null);

  const fetchQueue = useCallback(
    (signal) => api.queue({ signal }).then((result) => {
      if (signal?.aborted) return;
      if (!result.ok) return setQueue({ phase: "error", failure: result });
      const items = Array.isArray(result.data.data) ? result.data.data : [];
      setQueue({ phase: "ready", items });
      setSelected((current) => (current && items.some((i) => i.id === current) ? current : (items.find((i) => i.status === "ASSIGNED") ?? items[0])?.id ?? null));
    }),
    [api],
  );

  useEffect(() => {
    const controller = new AbortController();
    void fetchQueue(controller.signal);
    return () => controller.abort();
  }, [fetchQueue]);

  useEffect(() => {
    if (queue.phase !== "loading") heading.current?.focus();
  }, [queue.phase]);

  const unavailable = queue.phase === "error" && queue.failure.kind === "unavailable";

  return (
    <main className="verification verification--wide">
      <div className="verification__container">
        <PageHeading
          headingRef={heading}
          eyebrow={t("Verification Committee")}
          title={t("Assigned verification cases")}
          intro={t("You see only the cases the Super Admin assigned to you.")}
        />
        <SimulationNotice />

        {queue.phase === "loading" && <LoadingState message={t("Loading your cases…")} />}
        {queue.phase === "error" && (
          <ErrorState
            announce
            title={t(
              unavailable
                ? "Verification is not available yet"
                : queue.failure.kind === "forbidden"
                  ? "You cannot review verification cases"
                  : "We could not load your cases",
            )}
            description={t(
              unavailable
                ? "This feature is not turned on in this environment. The rest of the app works as usual."
                : queue.failure.kind === "forbidden"
                  ? "Only assigned Verification Committee members can open this page."
                  : "Check your connection and try again.",
            )}
            retryLabel={t("Try again")}
            onRetry={queue.failure.kind === "forbidden" ? undefined : () => { setQueue({ phase: "loading" }); void fetchQueue(); }}
          />
        )}
        {queue.phase === "ready" && queue.items.length === 0 && (
          <EmptyState title={t("No cases are assigned to you")} description={t("New cases appear here after the Super Admin assigns them.")} />
        )}
        {queue.phase === "ready" && queue.items.length > 0 && (
          <div className="verification__split">
            <Card as="nav" className="verification__queue" aria-label={t("Assigned cases")}>
              <ul className="verification__plain">
                {queue.items.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      className="verification__case"
                      aria-current={item.id === selected ? "true" : undefined}
                      onClick={() => setSelected(item.id)}
                    >
                      <span className="verification__strong">{caseTitle(item, t)}</span>
                      <span className="verification__label">{formatWhen(item.createdAt, locale)}</span>
                      <Badge variant={caseStatusBadge(item.status)}>{t(CASE_STATUS_LABEL[item.status] ?? "Open")}</Badge>
                    </button>
                  </li>
                ))}
              </ul>
            </Card>
            <Card as="section" className="verification__card" aria-label={t("Case details")}>
              {selected && <Detail key={selected} api={api} caseId={selected} onDecided={() => void fetchQueue()} />}
            </Card>
          </div>
        )}
      </div>
    </main>
  );
}
