import { setProfileAccount, profileAccountId } from "./profileCache.js";
import {
  fetchProfileResult,
  isServerProfileId,
} from "./remoteStudentProfile.js";
import { fetchOwnPortfolio, fetchPublicPortfolio } from "./remotePortfolio.js";

export function syncProfileSession(state) {
  const user =
    state.source === "server" &&
    state.phase === "ready" &&
    ["student", "client"].includes(state.session.user?.role)
      ? state.session.user
      : null;
  if (!setProfileAccount(user?.id ?? null) || !user) return;
  void fetchProfileResult(user.id, true);
  if (user.role === "student") void fetchOwnPortfolio(user.id);
}

export function preloadProfileHref(href, origin) {
  let url;
  try {
    url = new URL(href, origin);
  } catch {
    return;
  }
  if (url.origin !== origin) return;
  const ownId = profileAccountId();
  if (/^\/profile(?:\/edit)?$/.test(url.pathname) && ownId) {
    void fetchProfileResult(ownId, true);
    return;
  }
  const match = url.pathname.match(/^\/(students|clients)\/([^/]+)$/);
  if (!match || !isServerProfileId(match[2])) return;
  const id = match[2];
  const own = id === ownId && url.searchParams.get("view") !== "public";
  void fetchProfileResult(id, own);
  if (match[1] === "students")
    void (own ? fetchOwnPortfolio(id) : fetchPublicPortfolio(id));
}
