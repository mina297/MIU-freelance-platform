import { useEffect, useState } from "react";
import { useLanguage } from "../../../i18n/LanguageContext.js";
import { listAdminUsers, setAdminUserStatus } from "../../../api/adminApi.js";
import { AdminDialog, Badge, DataTable, Panel } from "./AdminUi.jsx";
import {
  ADMIN_USER_ROLES,
  ADMIN_USER_STATUSES,
  roleLabel,
  statusActions,
  statusLabel,
  verificationLabels,
} from "./adminUsersModel.js";

const PAGE_SIZE = 10;
const REASON_MIN = 10;
const REASON_MAX = 500;
const ERRORS = {
  forbidden: "Only the Super Admin can change an account.",
  unauthorized: "Your session has ended. Sign in again to continue.",
  conflict: "This account can no longer be changed. The list was refreshed.",
  not_found: "This account no longer exists.",
  validation: "Check the reason and try again.",
  unavailable: "The account service could not be reached. Nothing was changed. Please try again.",
};
const DIALOG_TITLES = { SUSPENDED: "Suspend account", BANNED: "Ban account", ACTIVE: "Restore account" };
const DIALOG_NOTES = {
  SUSPENDED: "The person cannot sign in or act until the account is restored.",
  BANNED: "A ban is final. The account cannot be restored afterwards.",
  ACTIVE: "The person can sign in and act again.",
};
const SEARCH_DELAY = 300;

const shortDate = (value, locale) =>
  value ? new Date(value).toLocaleDateString(locale === "ar-EG" ? "ar-EG" : "en-GB") : "—";

/** User directory: every account in the database, read-only. Search, role and status filters, paged. */
export default function AdminUsersSection({ initialSearch = "" }) {
  const { t, locale } = useLanguage();
  const [typed, setTyped] = useState(initialSearch);
  const [query, setQuery] = useState({ search: initialSearch.trim(), role: "", status: "", page: 1, attempt: 0 });
  const [list, setList] = useState({ phase: "loading" });
  const [acting, setActing] = useState(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // The text box waits a moment so every keystroke does not hit the server.
  useEffect(() => {
    const timer = setTimeout(() => {
      const next = typed.trim();
      setQuery((q) => {
        if (q.search === next) return q;
        setList({ phase: "loading" });
        return { ...q, search: next, page: 1 };
      });
    }, SEARCH_DELAY);
    return () => clearTimeout(timer);
  }, [typed]);

  useEffect(() => {
    let current = true;
    const params = {
      page: query.page,
      pageSize: PAGE_SIZE,
      ...(query.search ? { search: query.search } : {}),
      ...(query.role ? { role: query.role } : {}),
      ...(query.status ? { status: query.status } : {}),
    };
    listAdminUsers(params).then((result) => {
      if (current) setList(result.ok ? { phase: "ready", rows: result.rows, meta: result.meta } : { phase: "error", reason: result.reason });
    });
    return () => {
      current = false;
    };
  }, [query]);

  const change = (patch) => {
    setList({ phase: "loading" });
    setQuery((q) => ({ ...q, ...patch }));
  };

  function open(row, action) {
    setActing({ row, ...action });
    setReason("");
    setError("");
  }
  async function submit(event) {
    event.preventDefault();
    const text = reason.trim();
    if (text.length < REASON_MIN || text.length > REASON_MAX) {
      setError(t("Give a reason of {min} to {max} characters.", { min: REASON_MIN, max: REASON_MAX }));
      return;
    }
    setBusy(true);
    setError("");
    const result = await setAdminUserStatus(acting.row.id, { status: acting.status, reason: text });
    setBusy(false);
    if (!result.ok && result.reason === "unavailable") {
      setError(t(ERRORS.unavailable));
      return;
    }
    setActing(null);
    setNotice(result.ok ? t("Account updated. The change was recorded in the audit log.") : t(ERRORS[result.reason] ?? "The change could not be recorded."));
    change({});
  }

  return (
    <Panel
      title="User directory"
      subtitle="Every account in the database. Suspend, restore or ban an account with a recorded reason."
    >
      {notice && (
        <p role="status" className="ac-notice">
          {notice}
        </p>
      )}
      <div className="ac-filters">
        <label>
          {t("Search accounts")}
          <input type="search" value={typed} onChange={(event) => setTyped(event.target.value)} />
        </label>
        <label>
          {t("Role")}
          <select value={query.role} onChange={(event) => change({ role: event.target.value, page: 1 })}>
            {ADMIN_USER_ROLES.map((option) => (
              <option key={option.value} value={option.value}>
                {t(option.label)}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t("Account status")}
          <select value={query.status} onChange={(event) => change({ status: event.target.value, page: 1 })}>
            {ADMIN_USER_STATUSES.map((option) => (
              <option key={option.value} value={option.value}>
                {t(option.label)}
              </option>
            ))}
          </select>
        </label>
      </div>
      {list.phase === "loading" && (
        <p className="ac-empty" role="status">
          {t("Loading accounts…")}
        </p>
      )}
      {list.phase === "error" && (
        <p className="ac-empty" role="alert">
          {list.reason === "forbidden" || list.reason === "unauthorized"
            ? t("Sign in as the Super Admin to see accounts.")
            : t("Accounts could not be loaded. Please try again.")}{" "}
          {list.reason !== "forbidden" && list.reason !== "unauthorized" && (
            <button type="button" onClick={() => change({ attempt: query.attempt + 1 })}>
              {t("Try again")}
            </button>
          )}
        </p>
      )}
      {list.phase === "ready" && (
        <>
          <DataTable
            tableClassName="ac-user-table"
            rows={list.rows}
            empty="No matching records."
            columns={[
              { key: "name", label: "Account" },
              { key: "email", label: "Email" },
              { key: "role", label: "Role", render: (row) => t(roleLabel(row.role)) },
              { key: "accountStatus", label: "Account status", render: (row) => <Badge>{t(statusLabel(row.accountStatus))}</Badge> },
              {
                key: "verificationStatus",
                label: "Verification",
                render: (row) => (row.verificationStatus ? t(verificationLabels[row.verificationStatus]) : "—"),
              },
              { key: "createdAt", label: "Joined", render: (row) => shortDate(row.createdAt, locale) },
              {
                key: "action",
                label: "Action",
                render: (row) => {
                  const actions = statusActions(row);
                  if (!actions.length) return "—";
                  return (
                    <span className="ac-actions">
                      {actions.map((action) => (
                        <button type="button" key={action.status} onClick={() => open(row, action)} aria-label={`${t(action.label)} ${row.name}`}>
                          {t(action.label)}
                        </button>
                      ))}
                    </span>
                  );
                },
              },
            ]}
          />
          <p className="ac-empty" role="status">
            {t("{count} accounts", { count: list.meta.total })}
          </p>
          {list.meta.totalPages > 1 && (
            <nav className="ac-actions" aria-label={t("Account pages")}>
              <button type="button" disabled={list.meta.page <= 1} onClick={() => change({ page: list.meta.page - 1 })}>
                {t("Previous page")}
              </button>
              <span>
                {list.meta.page} / {list.meta.totalPages}
              </span>
              <button type="button" disabled={list.meta.page >= list.meta.totalPages} onClick={() => change({ page: list.meta.page + 1 })}>
                {t("Next page")}
              </button>
            </nav>
          )}
        </>
      )}
      {acting && (
        <AdminDialog title={t(DIALOG_TITLES[acting.status])} close={() => !busy && setActing(null)}>
          <form onSubmit={submit} aria-busy={busy}>
            <p>
              {acting.row.name} · {acting.row.email}
            </p>
            <p>{t(DIALOG_NOTES[acting.status])}</p>
            <label>
              {t("Reason (required)")}
              <textarea value={reason} maxLength={REASON_MAX} onChange={(event) => setReason(event.target.value)} required />
            </label>
            <p role="alert">{error}</p>
            <div className="ac-actions">
              <button type="button" onClick={() => setActing(null)} disabled={busy}>
                {t("Cancel")}
              </button>
              <button className="ac-primary" disabled={busy}>
                {busy ? t("Please wait…") : t("Confirm")}
              </button>
            </div>
          </form>
        </AdminDialog>
      )}
    </Panel>
  );
}
