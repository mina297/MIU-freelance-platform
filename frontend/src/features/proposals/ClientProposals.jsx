import { useLanguage } from "../../i18n/LanguageContext.js";
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, ArrowRight, Bookmark, Scale } from "lucide-react";
import { useAuth } from "../../hooks/useAuth.js";
import { useRemoteData } from "../../hooks/useRemoteData.js";
import {
  decideProposal,
  loadProjectReview,
  projectFailure,
} from "../../api/projectsApi.js";
import {
  filterClientProposals,
  proposalLabel,
  proposalStudentName,
} from "./clientProposalModel.js";
import { formatEGP } from "../../utils/formatEGP.js";
import { formatDate } from "../../utils/formatDate.js";
import Input from "../../components/ui/Input.jsx";
import Select from "../../components/ui/Select.jsx";
import Checkbox from "../../components/ui/Checkbox.jsx";
import Button from "../../components/ui/Button.jsx";
import ProposalComparison from "./ProposalComparison.jsx";
import ProposalDecisionActions from "./ProposalDecisionActions.jsx";
import LoadingState from "../../components/feedback/LoadingState.jsx";
import ErrorState from "../../components/feedback/ErrorState.jsx";
import "../projects/project-create.css";
import "./client-proposals.css";

function ReviewWorkspace({ project, proposals, onChanged }) {
  const { t, locale } = useLanguage();

  const navigate = useNavigate();
  const [busyId, setBusyId] = useState(null);
  const [filters, setFilters] = useState({
    query: "",
    status: "all",
    sort: "newest",
  });
  const [selectedIds, setSelectedIds] = useState([]);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const heading = useRef(null);
  const accepted = proposals.some((proposal) => proposal.status === "accepted");
  const resultsHeading = useRef(null);
  const restoreResultsFocus = useRef(false);
  useEffect(() => {
    heading.current?.focus();
  }, []);
  useEffect(() => {
    if (restoreResultsFocus.current) {
      resultsHeading.current?.focus();
      restoreResultsFocus.current = false;
    }
  }, [notice]);
  const visible = filterClientProposals(proposals, filters);
  const selected = selectedIds
    .map((id) => proposals.find((proposal) => proposal.id === id))
    .filter(Boolean);
  const setFilter = (key) => (event) =>
    setFilters((current) => ({ ...current, [key]: event.target.value }));
  function toggleCompare(proposal, checked) {
    if (checked && selectedIds.length >= 3) return;
    setSelectedIds((current) =>
      checked
        ? [...current, proposal.id]
        : current.filter((id) => id !== proposal.id),
    );
    setNotice(
      t(checked ? "{name} added to comparison." : "{name} removed from comparison.", {
        name: proposalStudentName(proposal),
      }),
    );
  }
  async function shortlist(proposal) {
    if (busyId) return;
    setBusyId(proposal.id);
    const result = await decideProposal(
      proposal.id,
      proposal.status === "shortlisted" ? "unshortlist" : "shortlist",
    );
    setBusyId(null);
    if (!result.ok) {
      setError(projectFailure(result));
      setNotice("");
      return;
    }
    setError("");
    if (filters.status !== "all" && filters.status !== result.data.status)
      restoreResultsFocus.current = true;
    setNotice(
      t("{name}: {status}.", {
        name: proposalStudentName(proposal),
        status: t(
          result.data.status === "shortlisted"
            ? "Shortlisted"
            : "Removed from shortlist",
        ),
      }),
    );
    onChanged();
  }
  return (
    <main className="project-create client-proposals">
      <section className="project-create__hero">
        <div className="project-create__container">
          <div className="project-create__hero-links">
            <Link to="/client/projects">
              <ArrowLeft size={16} aria-hidden="true" /> {t("My projects")}
            </Link>
            <Link to={`/projects/${project.id}`}>
              {t("View project")} <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </div>
          <p className="project-create__eyebrow">
            {t("THE RIGHT PEOPLE. THE RIGHT APPROACH.")}
          </p>
          <h1 ref={heading} tabIndex={-1}>
            {t("Meet the talent.")}
            <br />
            <em>{t("Find your next collaborator.")}</em>
          </h1>
          <p>{project.title}</p>
          <div className="client-proposals__hero-facts">
            <span>
              {formatEGP(project.budgetEGP, locale)} {t("project budget")}
            </span>
            <span>
              {proposals.length} {t("proposals received")}
            </span>
            <span>
              {
                proposals.filter(
                  (proposal) => proposal.status === "shortlisted",
                ).length
              }{" "}
              {t("shortlisted")}
            </span>
          </div>
        </div>
      </section>
      <div className="project-create__container client-proposals__body">
        <p className="client-proposals__disclosure">
          {t(
            "Accepting an offer creates an order awaiting payment. Payments run in sandbox mode, so no real money moves.",
          )}
        </p>
        <p role="status" className="client-proposals__notice">
          {t(notice)}
        </p>
        {error && (
          <p role="alert" className="project-create__alert">
            {t(error)}
          </p>
        )}
        {accepted && (
          <div className="project-create__panel project-create__brief">
            <h2 className="text-xl font-bold">{t("Project order created")}</h2>
            <p className="mt-3">
              {t(
                "You accepted a proposal on this project, which created its order. Open your orders to follow the work.",
              )}
            </p>
            <div className="project-create__success-links">
              <Link to="/client/orders">{t("View your orders")}</Link>
            </div>
          </div>
        )}
        {project.status !== "open" && (
          <p className="project-create__alert">
            {t(
              "This project is not open. Proposals can be reviewed and compared, but shortlisting is unavailable.",
            )}
          </p>
        )}
        <section
          className="project-create__panel client-proposals__filters"
          aria-label={t("Filter and sort proposals")}
        >
          <Input
            label={t("Search proposals")}
            type="search"
            value={filters.query}
            onChange={setFilter("query")}
            placeholder={t("Student name or cover message")}
          />
          <Select
            label={t("Proposal status")}
            value={filters.status}
            onChange={setFilter("status")}
          >
            {[
              "all",
              "submitted",
              "shortlisted",
              "accepted",
              "rejected",
              "withdrawn",
            ].map((status) => (
              <option key={status} value={status}>
                {status === "all" ? t("All statuses") : proposalLabel(status)}
              </option>
            ))}
          </Select>
          <Select
            label={t("Sort proposals")}
            value={filters.sort}
            onChange={setFilter("sort")}
          >
            <option value="newest">{t("Newest first")}</option>
            <option value="price">{t("Lowest price")}</option>
            <option value="delivery">{t("Shortest delivery")}</option>
          </Select>
        </section>
        <section
          aria-labelledby="proposal-comparison-heading"
          className="project-create__panel client-proposals__comparison"
        >
          <div className="client-proposals__section-heading">
            <div>
              <p className="project-create__eyebrow">
                {t("A CLEARER PERSPECTIVE")}
              </p>
              <h2 id="proposal-comparison-heading">
                <Scale aria-hidden="true" size={22} /> {t("Compare offers (")}
                {selected.length}/3)
              </h2>
            </div>
            {selected.length > 0 && (
              <Button
                variant="outline"
                onClick={() => {
                  setSelectedIds([]);
                  setNotice("Comparison selection cleared.");
                }}
              >
                {t("Clear comparison")}
              </Button>
            )}
          </div>
          <ProposalComparison proposals={selected} />
        </section>
        <section aria-labelledby="incoming-proposals-heading">
          <div className="client-proposals__section-heading">
            <h2
              id="incoming-proposals-heading"
              ref={resultsHeading}
              tabIndex={-1}
            >
              {t("Incoming proposals")}
            </h2>
            <p>
              {visible.length} {t("of")} {proposals.length} {t("shown")}
            </p>
          </div>
          {!visible.length ? (
            <div className="project-create__panel project-create__brief">
              <h3>
                {proposals.length
                  ? t("No matching proposals")
                  : t("Your next collaborator is still on the way")}
              </h3>
              <p>
                {proposals.length
                  ? t("Try a different search or status filter.")
                  : t(
                      "New proposals will appear here. You can return after a student submits one.",
                    )}
              </p>
              {proposals.length > 0 && (
                <Button
                  className="mt-4"
                  variant="outline"
                  onClick={() =>
                    setFilters({ query: "", status: "all", sort: "newest" })
                  }
                >
                  {t("Reset filters")}
                </Button>
              )}
            </div>
          ) : (
            <div className="client-proposals__cards">
              {visible.map((proposal) => {
                const name = proposalStudentName(proposal);
                const compared = selectedIds.includes(proposal.id);
                const canShortlist =
                  project.status === "open" &&
                  ["submitted", "shortlisted"].includes(proposal.status);
                return (
                  <article
                    key={proposal.id}
                    className="project-create__panel client-proposals__card"
                  >
                    <div className="client-proposals__card-main">
                      <div className="client-proposals__identity">
                        <span
                          className="client-proposals__avatar"
                          aria-hidden="true"
                        >
                          {name
                            .split(" ")
                            .slice(0, 2)
                            .map((part) => part[0])
                            .join("")}
                        </span>
                        <div>
                          <h3>{name}</h3>
                          <Link
                            to={`/students/${proposal.studentId}`}
                            className="text-sm text-[var(--theme-accent,var(--color-miu-red))] underline"
                          >
                            {t("View student profile")}
                          </Link>
                          <p>
                            {t("Submitted")}{" "}
                            {formatDate(
                              proposal.submittedAt.slice(0, 10),
                              locale,
                            )}
                          </p>
                        </div>
                        <span className="client-proposals__badge">
                          {proposalLabel(proposal.status)}
                        </span>
                      </div>
                      <p className="client-proposals__cover">
                        {proposal.coverMessage}
                      </p>
                      <Checkbox
                        label={t("Compare proposal from {value0}", {
                          value0: name,
                        })}
                        checked={compared}
                        disabled={!compared && selectedIds.length >= 3}
                        onChange={(event) =>
                          toggleCompare(proposal, event.target.checked)
                        }
                      />
                    </div>
                    <div className="client-proposals__offer">
                      <span className="project-create__eyebrow">
                        {t("PROPOSED PRICE")}
                      </span>
                      <strong>{formatEGP(proposal.priceEGP, locale)}</strong>
                      <span className="client-proposals__delivery">
                        {proposal.deliveryDays} {t("days delivery")}
                      </span>
                      <Button
                        variant={
                          proposal.status === "shortlisted"
                            ? "primary"
                            : "outline"
                        }
                        disabled={!canShortlist || Boolean(busyId)}
                        onClick={() => shortlist(proposal)}
                      >
                        <Bookmark size={16} aria-hidden="true" />
                        {proposal.status === "shortlisted"
                          ? t("Remove shortlist")
                          : t("Shortlist")}
                      </Button>
                      <ProposalDecisionActions
                        proposal={proposal}
                        project={project}
                        onResult={(result) => {
                          if (result.order?.id) {
                            navigate(`/orders/${result.order.id}`);
                            return;
                          }
                          restoreResultsFocus.current = true;
                          setError("");
                          setNotice(t("Proposal rejected."));
                          onChanged();
                        }}
                      />
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}

function Unavailable() {
  const { t } = useLanguage();
  return (
    <main className="project-create">
      <div className="project-create__container project-create__brief">
        <h1 className="text-3xl font-bold">{t("Proposals unavailable")}</h1>
        <p className="mt-4">
          {t("This project is unavailable or does not belong to your account.")}
        </p>
        <Link
          className="mt-6 inline-flex min-h-11 items-center text-[var(--theme-accent,var(--color-miu-red))] underline"
          to="/client/projects"
        >
          {t("Return to My projects")}
        </Link>
      </div>
    </main>
  );
}

/** `data` ({ project, proposals }) skips the request; tests pass it. */
export default function ClientProposals({ data }) {
  const { t } = useLanguage();

  const { projectId } = useParams();
  const { session } = useAuth();
  const remote = useRemoteData(data, () => loadProjectReview(projectId), projectId);
  if (remote.state === "loading")
    return (
      <main className="project-create">
        <div className="project-create__container project-create__brief">
          <LoadingState message={t("Loading proposals…")} />
        </div>
      </main>
    );
  if (remote.state === "error")
    return ["not_found", "forbidden"].includes(remote.reason) ? (
      <Unavailable />
    ) : (
      <main className="project-create">
        <div className="project-create__container project-create__brief">
          <ErrorState
            title={t("The proposals could not be loaded")}
            onRetry={remote.retry}
          />
        </div>
      </main>
    );
  const { project, proposals } = remote.data;
  if (project.clientId && project.clientId !== session.user?.id) return <Unavailable />;
  return (
    <ReviewWorkspace
      key={`${session.user?.id}:${projectId}`}
      project={project}
      proposals={proposals}
      onChanged={remote.retry}
    />
  );
}
