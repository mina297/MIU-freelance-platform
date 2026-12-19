import { useCallback, useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { useAuth } from "../../hooks/useAuth.js";
import { useLanguage } from "../../i18n/LanguageContext.js";
import LoadingState from "../../components/feedback/LoadingState.jsx";
import ErrorState from "../../components/feedback/ErrorState.jsx";
import Button from "../../components/ui/Button.jsx";
import OrderSummary from "../orders/OrderSummary.jsx";
import OrdersList from "../orders/OrdersList.jsx";
import { isServerProfileId } from "../profiles/utils/remoteStudentProfile.js";
import { communicationApi, communicationError } from "./api.js";
import { mapRemoteOrder } from "./orderModel.js";

function LiveOrder({ id }) {
  const { t } = useLanguage();
  const [state, setState] = useState({ phase: "loading" });
  const load = useCallback(signal => communicationApi.order(id, signal).then(result => {
    if (!signal?.aborted) setState(result.ok ? { phase: "ready", order: mapRemoteOrder(result.data.data) } : { phase: "error", error: communicationError(result) });
  }), [id]);
  useEffect(() => { const controller = new AbortController(); void load(controller.signal); return () => controller.abort(); }, [load]);
  if (state.phase === "ready") return <OrderSummary serverOrder={state.order} />;
  return <main className="project-create"><div className="project-create__container project-create__brief">
    {state.phase === "loading" ? <LoadingState message={t("Loading your order…")} /> : <ErrorState title={t("Order unavailable")} description={t(state.error)}
      retryLabel={t("Try again")} onRetry={() => { setState({ phase: "loading" }); void load(); }} />}
  </div></main>;
}
export function OrderEntry() {
  const { orderId } = useParams();
  const { session } = useAuth();
  return isServerProfileId(orderId) ? <LiveOrder key={`${orderId}:${session.user.id}`} id={orderId} /> : <OrderSummary />;
}
function LiveOrders({ role }) {
  const { t } = useLanguage();
  const [state, setState] = useState({ phase: "loading", rows: [], page: 0, pages: 0 });
  const load = useCallback((page = 1, signal) => communicationApi.orders(page, signal).then(result => {
    if (signal?.aborted) return;
    if (!result.ok) return setState(current => ({ ...current, phase: current.rows.length ? "ready" : "error", error: communicationError(result) }));
    setState(current => ({ phase: "ready", rows: page === 1 ? result.data.data.map(mapRemoteOrder) : [...new Map([...current.rows, ...result.data.data.map(mapRemoteOrder)].map(item => [item.id, item])).values()],
      page, pages: result.data.meta.totalPages }));
  }), []);
  useEffect(() => { const controller = new AbortController(); void load(1, controller.signal); return () => controller.abort(); }, [load]);
  return <><OrdersList role={role} state={state.phase} serverRecords={state.rows} onRetry={() => void load()}
    remoteNotice="Counts and filters apply to loaded orders." />
    {state.error && state.rows.length > 0 && <p role="alert">{t(state.error)}</p>}
    {state.page < state.pages && <Button variant="outline" onClick={() => void load(state.page + 1)}>{t("Load more orders")}</Button>}
  </>;
}
export function OrdersEntry({ role }) {
  const { session } = useAuth();
  return isServerProfileId(session.user.id) ? <LiveOrders key={session.user.id} role={role} /> : <OrdersList role={role} />;
}
