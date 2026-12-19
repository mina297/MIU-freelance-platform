import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../../hooks/useAuth.js";
import { useLanguage } from "../../i18n/LanguageContext.js";
import Card from "../../components/ui/Card.jsx";
import Button from "../../components/ui/Button.jsx";
import Checkbox from "../../components/ui/Checkbox.jsx";
import LoadingState from "../../components/feedback/LoadingState.jsx";
import ErrorState from "../../components/feedback/ErrorState.jsx";
import EmptyState from "../../components/feedback/EmptyState.jsx";
import { communicationApi, communicationError } from "./api.js";
import { notificationStore } from "./notificationStore.js";
import { useNotifications } from "./useNotifications.js";
import { notificationGroups } from "../profiles/freelancerSettingsModel.js";
import { formatDate } from "../../utils/formatDate.js";
import "../orders/order-workspace.css";
import "../projects/project-create.css";

const titles = {
  MESSAGE_RECEIVED: "New order message",
  MESSAGE_REMINDER: "Unread message reminder",
  ORDER_CREATED: "New order",
  ORDER_UPDATED: "Order updated",
  VERIFICATION_UPDATED: "Verification update",
};
function Preferences() {
  const { t } = useLanguage();
  const [state, setState] = useState({
    phase: "loading",
    values: {},
    pending: {},
    error: null,
  });
  const load = useCallback(
    (signal) =>
      communicationApi.preferences(signal).then((result) => {
        if (!signal?.aborted)
          setState({
            phase: result.ok ? "ready" : "error",
            values: result.data?.data ?? {},
            email: result.data?.emailDeliveryAvailable,
            reminders: result.data?.remindersAvailable,
            pending: {},
            error: result.ok ? null : communicationError(result),
          });
      }),
    [],
  );
  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);
  async function change(key, value) {
    const previous = state.values[key];
    setState((current) => ({
      ...current,
      values: { ...current.values, [key]: value },
      pending: { ...current.pending, [key]: true },
      error: null,
    }));
    const result = await communicationApi.savePreferences({ [key]: value });
    setState((current) => ({
      ...current,
      values: {
        ...current.values,
        [key]: result.ok ? result.data.data[key] : previous,
      },
      pending: { ...current.pending, [key]: false },
      error: result.ok ? null : communicationError(result),
    }));
  }
  return (
    <Card className="order-workspace__panel">
      <h2>{t("Notification preferences")}</h2>
      <p>
        {t(
          state.email
            ? "Email notifications are enabled."
            : "Email notifications are not enabled in this environment.",
        )}
      </p>
      <p>
        {t(
          state.reminders
            ? "Unread messages can generate one reminder per order each day after 24 hours."
            : "Reminder scheduling is not enabled in this environment.",
        )}
      </p>
      {state.phase === "loading" && (
        <LoadingState message={t("Loading preferences…")} />
      )}
      {state.phase === "error" ? (
        <ErrorState
          title={t("Could not load preferences")}
          description={t(state.error)}
          retryLabel={t("Try again")}
          onRetry={() => {
            setState((current) => ({ ...current, phase: "loading" }));
            void load();
          }}
        />
      ) : (
        state.error && <p role="alert">{t(state.error)}</p>
      )}
      {state.phase === "ready" &&
        notificationGroups.map(([group, labels]) => (
          <fieldset key={group} className="order-workspace__attachments">
            <legend>{t(group)}</legend>
            {labels.map((label) => (
              <Checkbox
                key={label}
                label={label}
                checked={state.values[label] === true}
                disabled={state.pending[label]}
                onChange={(event) => void change(label, event.target.checked)}
              />
            ))}
          </fieldset>
        ))}
    </Card>
  );
}
export default function NotificationsPage() {
  const { session } = useAuth();
  const { t, locale } = useLanguage();
  const state = useNotifications();
  useEffect(() => {
    if (state.userId) void notificationStore.load();
  }, [state.userId]);
  return (
    <main className="project-create">
      <div className="project-create__container project-create__project-list">
        <h1>
          {t("Notifications")}
          {state.unreadCount !== null ? ` (${state.unreadCount})` : ""}
        </h1>
        <Button variant="outline" onClick={() => void notificationStore.load()}>
          {t("Refresh notifications")}
        </Button>
        {["idle", "loading"].includes(state.phase) && (
          <LoadingState message={t("Loading notifications…")} />
        )}
        {state.error && (
          <ErrorState
            title={t("Could not load notifications")}
            description={t(state.error)}
            onRetry={() => void notificationStore.load()}
            retryLabel={t("Try again")}
          />
        )}
        {state.phase === "ready" && !state.items.length && (
          <EmptyState
            title={t("No notifications yet")}
            description={t("New updates will appear here.")}
          />
        )}
        <ol className="order-workspace__messages">
          {state.items.map((item) => (
            <li className="order-workspace__message" key={item.id}>
              <h2>
                <Link
                  to={item.href}
                  onClick={() => void notificationStore.markRead(item.id)}
                >
                  {t(titles[item.kind] ?? "Notification")}
                </Link>
              </h2>
              <p>{formatDate(item.createdAt, locale)}</p>
              {!item.readAt && (
                <Button
                  variant="ghost"
                  onClick={() => void notificationStore.markRead(item.id)}
                >
                  {t("Mark as read")}
                </Button>
              )}
            </li>
          ))}
        </ol>
        {state.nextCursor && (
          <Button
            variant="outline"
            onClick={() => void notificationStore.load({ more: true })}
          >
            {t("Load more")}
          </Button>
        )}
        {["student", "client"].includes(session.user?.role) && (
          <Preferences key={session.user.id} />
        )}
      </div>
    </main>
  );
}
