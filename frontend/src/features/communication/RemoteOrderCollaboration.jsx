import { useCallback, useEffect, useRef, useState } from "react";
import { useLanguage } from "../../i18n/LanguageContext.js";
import Card from "../../components/ui/Card.jsx";
import Button from "../../components/ui/Button.jsx";
import Textarea from "../../components/ui/Textarea.jsx";
import Tabs from "../../components/ui/Tabs.jsx";
import LoadingState from "../../components/feedback/LoadingState.jsx";
import ErrorState from "../../components/feedback/ErrorState.jsx";
import { formatDate } from "../../utils/formatDate.js";
import { orderStatusLabels } from "../orders/orderListModel.js";
import { communicationApi, communicationError } from "./api.js";
import { mergeMessages } from "./orderModel.js";
import UploadedAttachments, {
  AttachmentLinks,
} from "./UploadedAttachments.jsx";
import { notificationStore } from "./notificationStore.js";
import MessageTranslation from "./MessageTranslation.jsx";
import { assistantApi } from "../chatbot/assistantApi.js";
import "../orders/order-workspace.css";

function Composer({ order, onPending, onSaved, onFailed }) {
  const { t } = useLanguage();
  const [text, setText] = useState(""),
    [files, setFiles] = useState([]);
  const [key, setKey] = useState(() => crypto.randomUUID());
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(null),
    [sent, setSent] = useState(false);
  const changeFiles = useCallback((next) => {
    setFiles(next);
    setKey(crypto.randomUUID());
  }, []);
  const input = useRef(null);
  async function send(event) {
    event.preventDefault();
    if (busy) return;
    if (!text.trim() || text.length > 2000)
      return setError("Write a message of up to 2000 characters.");
    if (files.length > 3) return setError("Choose up to three attachments.");
    if (files.some((item) => item.phase !== "ready"))
      return setError("Wait for attachments to finish uploading.");
    setBusy(true);
    setError(null);
    setSent(false);
    onPending({
      id: key,
      text: text.trim(),
      attachments: files.map((item) => item.attachment),
    });
    const result = await communicationApi.send(
      order.id,
      { text, attachmentIds: files.map((item) => item.attachment.id) },
      key,
    );
    setBusy(false);
    if (!result.ok) {
      onFailed(key);
      setError(communicationError(result));
      return;
    }
    onSaved(key, result.data.data);
    setText("");
    setFiles([]);
    setKey(crypto.randomUUID());
    setSent(true);
    input.current?.focus();
  }
  return (
    <form className="order-workspace__form" onSubmit={send} noValidate>
      <Textarea
        ref={input}
        label={t("Message your order participant")}
        name="order-message"
        rows={4}
        maxLength={2000}
        required
        disabled={busy}
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          setKey(crypto.randomUUID());
        }}
      />
      <UploadedAttachments
        orderId={order.id}
        files={files}
        setFiles={changeFiles}
        disabled={busy}
      />
      {error && (
        <p className="project-create__alert" role="alert">
          {t(error)}
        </p>
      )}
      {sent && <p role="status">{t("Message sent.")}</p>}
      <Button
        type="submit"
        loading={busy}
        disabled={files.some((item) => item.phase !== "ready")}
      >
        {t(error ? "Try again" : "Send message")}
      </Button>
    </form>
  );
}
export default function RemoteOrderCollaboration({ order, session }) {
  const { t, locale } = useLanguage();
  const [tab, setTab] = useState("requirements"),
    [state, setState] = useState({
      phase: "loading",
      detailsPhase: "loading",
      messages: [],
      notes: [],
      deliveries: [],
      nextAfter: null,
      error: null,
    });
  const [draft, setDraft] = useState(""),
    [savingNote, setSavingNote] = useState(false),
    [preview, setPreview] = useState(null);
  const messages = useRef([]),
    nextAfter = useRef(null);
  const lastRead = useRef(null);
  const [translationAvailable, setTranslationAvailable] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    void assistantApi.config(controller.signal).then((result) => {
      if (!controller.signal.aborted)
        setTranslationAvailable(result.ok && result.data.available);
    });
    return () => controller.abort();
  }, []);
  const loadMessages = useCallback(
    (signal, { initial = false } = {}) =>
      communicationApi
        .messages(
          order.id,
          initial ? 0 : (messages.current.at(-1)?.sequence ?? 0),
          signal,
        )
        .then((result) => {
          if (signal?.aborted) return;
          if (!result.ok)
            return setState((current) => ({
              ...current,
              phase: current.phase === "ready" ? "ready" : "error",
              error: communicationError(result),
            }));
          messages.current = mergeMessages(
            initial ? [] : messages.current,
            result.data.data,
          );
          nextAfter.current = result.data.nextAfter;
          setState((current) => ({
            ...current,
            phase: "ready",
            messages: messages.current,
            nextAfter: result.data.nextAfter,
            unreadCount: result.data.unreadCount,
            error: null,
          }));
        }),
    [order.id],
  );
  const loadDetails = useCallback(
    (signal) =>
      Promise.all([
        communicationApi.requirements(order.id, signal),
        communicationApi.deliveries(order.id, signal),
      ]).then(([notes, deliveries]) => {
        if (signal?.aborted) return;
        setState((current) => ({
          ...current,
          detailsPhase: notes.ok && deliveries.ok ? "ready" : "error",
          notes: notes.ok ? notes.data.data : current.notes,
          deliveries: deliveries.ok ? deliveries.data.data : current.deliveries,
          detailsError:
            !notes.ok || !deliveries.ok
              ? communicationError(!notes.ok ? notes : deliveries)
              : null,
        }));
      }),
    [order.id],
  );
  useEffect(() => {
    const controller = new AbortController();
    void loadMessages(controller.signal, { initial: true });
    void loadDetails(controller.signal);
    const timer = setInterval(() => {
      if (document.visibilityState === "visible" && !nextAfter.current)
        void loadMessages(controller.signal);
    }, 15000);
    return () => {
      controller.abort();
      clearInterval(timer);
    };
  }, [loadMessages, loadDetails]);
  useEffect(() => {
    if (
      tab !== "messages" ||
      !state.messages.length ||
      lastRead.current === state.messages.at(-1).id
    )
      return;
    const controller = new AbortController();
    const through = state.messages.at(-1).id;
    void communicationApi.readMessages(order.id, through).then((result) => {
      if (controller.signal.aborted) return;
      if (result.ok) {
        lastRead.current = through;
        setState((current) => ({
          ...current,
          unreadCount: result.data.unreadCount,
        }));
        void notificationStore.count();
      } else
        setState((current) => ({
          ...current,
          error: communicationError(result),
        }));
    });
    return () => controller.abort();
  }, [tab, order.id, state.messages]);
  async function saveNote(event) {
    event.preventDefault();
    if (savingNote) return;
    if (!draft.trim() || draft.length > 2000)
      return setState((current) => ({
        ...current,
        detailsError: "Write a note of up to 2000 characters.",
      }));
    setSavingNote(true);
    const result = await communicationApi.saveRequirements(order.id, draft);
    setSavingNote(false);
    if (!result.ok)
      return setState((current) => ({
        ...current,
        detailsError: communicationError(result),
      }));
    setDraft("");
    void loadDetails();
  }
  const writable = !["completed", "cancelled"].includes(order.status);
  const timeline = [
    { id: order.id, createdAt: order.createdAt, label: "Order created" },
    ...state.messages.map((message) => ({
      id: message.id,
      createdAt: message.createdAt,
      label: "Message sent",
    })),
  ].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  return (
    <section
      className="order-workspace"
      aria-labelledby="order-workspace-heading"
    >
      <div className="order-workspace__heading">
        <div>
          <p className="project-create__eyebrow">
            {t("ONE SPACE. A CLEARER COLLABORATION.")}
          </p>
          <h2 id="order-workspace-heading">{t("Order workspace")}</h2>
        </div>
        <span>{t("Participant-only")}</span>
      </div>
      <p className="order-workspace__disclosure">
        {t(
          "Messages and attachments are saved to your account and visible only to this order's participants. This page does not move money.",
        )}
      </p>
      <Tabs
        label={t("Order workspace sections")}
        value={tab}
        onValueChange={setTab}
        items={[
          {
            id: "requirements",
            label: t("Requirements"),
            content: (
              <Card className="order-workspace__panel">
                <h3>{t("Client requirements")}</h3>
                <p>
                  {t(
                    "Coordination notes only. These do not amend the agreed price, package scope or order status.",
                  )}
                </p>
                {state.detailsPhase === "loading" && (
                  <LoadingState message={t("Loading order details…")} />
                )}
                {state.detailsError && (
                  <ErrorState
                    title={t("Could not load order details")}
                    description={t(state.detailsError)}
                    onRetry={() => void loadDetails()}
                    retryLabel={t("Try again")}
                  />
                )}
                {state.notes.map((note) => (
                  <blockquote className="order-workspace__text" key={note.id}>
                    {note.body ?? note.note}
                    <p>{formatDate(note.createdAt, locale)}</p>
                  </blockquote>
                ))}
                {state.detailsPhase === "ready" && !state.notes.length && (
                  <p>{t("No requirements notes yet.")}</p>
                )}
                {session.user.role === "client" && writable && (
                  <form
                    className="order-workspace__form"
                    onSubmit={saveNote}
                    noValidate
                  >
                    <Textarea
                      label="Client requirements notes"
                      value={draft}
                      maxLength={2000}
                      rows={6}
                      onChange={(event) => setDraft(event.target.value)}
                      required
                      disabled={savingNote}
                    />
                    <Button type="submit" loading={savingNote}>
                      {t("Save requirements")}
                    </Button>
                  </form>
                )}
              </Card>
            ),
          },
          {
            id: "messages",
            label:
              state.unreadCount > 0
                ? t("Messages ({count}) · {unread} unread", {
                    count: state.messages.length,
                    unread: state.unreadCount,
                  })
                : `${t("Messages")} (${state.messages.length})`,
            content: (
              <Card className="order-workspace__panel">
                <h3>{t("Messages")}</h3>
                <Button variant="ghost" onClick={() => void loadMessages()}>
                  {t("Refresh messages")}
                </Button>
                {state.phase === "loading" && (
                  <LoadingState message={t("Loading messages…")} />
                )}
                {state.error && (
                  <ErrorState
                    title={t("Could not load messages")}
                    description={t(state.error)}
                    retryLabel={t("Try again")}
                    onRetry={() => void loadMessages()}
                  />
                )}
                <ol className="order-workspace__messages">
                  {state.messages.map((message) => (
                    <li
                      key={message.id}
                      className={
                        message.sender.id === session.user.id
                          ? "order-workspace__message order-workspace__message--own"
                          : "order-workspace__message"
                      }
                    >
                      <strong>{message.sender.displayName}</strong>
                      <span>
                        {" · "}
                        {formatDate(message.createdAt, locale)}
                      </span>
                      <p className="order-workspace__text">{message.text}</p>
                      <AttachmentLinks items={message.attachments} />
                      {translationAvailable && (
                        <MessageTranslation
                          orderId={order.id}
                          messageId={message.id}
                        />
                      )}
                    </li>
                  ))}
                  {preview && (
                    <li className="order-workspace__message order-workspace__message--own">
                      <strong>{session.user.displayName}</strong>
                      <p className="order-workspace__text">{preview.text}</p>
                      <p role="status">{t("Sending…")}</p>
                    </li>
                  )}
                </ol>
                {state.phase === "ready" && !state.messages.length && (
                  <p>{t("No messages yet.")}</p>
                )}
                {state.nextAfter && (
                  <Button variant="outline" onClick={() => void loadMessages()}>
                    {t("Load more messages")}
                  </Button>
                )}
                {writable && state.phase === "ready" && (
                  <Composer
                    order={order}
                    onPending={setPreview}
                    onFailed={() => setPreview(null)}
                    onSaved={(key, item) => {
                      setPreview(null);
                      if (nextAfter.current) {
                        void loadMessages();
                        return;
                      }
                      messages.current = mergeMessages(messages.current, [
                        item,
                      ]);
                      setState((current) => ({
                        ...current,
                        messages: messages.current,
                      }));
                    }}
                  />
                )}
                {!writable && (
                  <p>
                    {t(
                      "Messages are read-only for completed or cancelled orders.",
                    )}
                  </p>
                )}
              </Card>
            ),
          },
          {
            id: "delivery",
            label: t("Delivery & revisions"),
            content: (
              <Card className="order-workspace__panel">
                <h3>{t("Delivery history")}</h3>
                {state.detailsPhase === "loading" && (
                  <LoadingState message={t("Loading order details…")} />
                )}
                {state.detailsError && (
                  <ErrorState
                    title={t("Could not load order details")}
                    description={t(state.detailsError)}
                    onRetry={() => void loadDetails()}
                    retryLabel={t("Try again")}
                  />
                )}
                {state.deliveries.map((item) => (
                  <div key={item.id}>
                    <p className="order-workspace__text">{item.message}</p>
                    <p>{formatDate(item.createdAt, locale)}</p>
                    {item.revisionRequest && (
                      <blockquote className="order-workspace__text">
                        <strong>{t("Revision requested")}</strong>
                        <p>{item.revisionRequest.reason}</p>
                      </blockquote>
                    )}
                  </div>
                ))}
                {state.detailsPhase === "ready" && !state.deliveries.length && (
                  <p>{t("No deliveries yet.")}</p>
                )}
              </Card>
            ),
          },
          {
            id: "progress",
            label: t("Progress & activity"),
            content: (
              <Card className="order-workspace__panel">
                <h3>{t(orderStatusLabels[order.status])}</h3>
                <ol className="order-workspace__timeline">
                  {timeline.map((item) => (
                    <li key={item.id}>
                      <strong>{t(item.label)}</strong>
                      <p>{formatDate(item.createdAt, locale)}</p>
                    </li>
                  ))}
                </ol>
              </Card>
            ),
          },
        ].sort(
          (a, b) =>
            ["delivery", "requirements", "messages", "progress"].indexOf(a.id) -
            ["delivery", "requirements", "messages", "progress"].indexOf(b.id),
        )}
      />
    </section>
  );
}
