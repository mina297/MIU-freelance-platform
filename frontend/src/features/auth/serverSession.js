import { authApi } from "./authApi.js";
import { INITIAL_SESSION, isActiveUser, sessionReducer } from "./session.js";

const fail = (message) => ({ ok: false, errors: { form: message } });
const cancelled = () => ({ ok: false, cancelled: true });
const empty = (phase = "ready") => ({
  session: INITIAL_SESSION,
  source: null,
  accountInformation: null,
  phase,
  error: null,
  errorAction: null,
});

export function createServerSession({
  api = authApi,
  onAuthenticated = () => {},
  onStateChange = () => {},
} = {}) {
  let state = empty("loading");
  let revision = 0;
  let queue = Promise.resolve();
  let reading = null;
  let readController = null;
  const listeners = new Set();
  const publish = (next, id) => {
    if (id !== revision) return;
    state = next;
    onStateChange(next);
    listeners.forEach((listener) => listener());
  };
  const enqueue = (work) => {
    const result = queue.then(work, work);
    queue = result.catch(() => {});
    return result;
  };
  const error = (message, action, id) => {
    publish({ ...empty("error"), error: message, errorAction: action }, id);
    return fail(message);
  };
  function authenticated(user, source, id) {
    if (id !== revision) return cancelled();
    if (!isActiveUser(user))
      return error(
        "We could not check your session. Try again.",
        "restore",
        id,
      );
    onAuthenticated(user);
    publish(
      {
        ...empty(),
        session: sessionReducer(INITIAL_SESSION, { type: "start", user }),
        source,
        accountInformation:
          source === "server"
            ? { email: user.email, country: user.country }
            : null,
      },
      id,
    );
    return { ok: true, user };
  }
  function mutate(phase, task) {
    const id = ++revision;
    readController?.abort();
    publish(empty(phase), id);
    return enqueue(async () => {
      if (id !== revision) return cancelled();
      return task(id);
    });
  }

  // Background check of an optimistic sign-in. Only a definitive mismatch revokes
  // access; a network blip is left to the normal focus/route revalidation.
  async function confirmSignIn(user, id) {
    let confirmed;
    try {
      confirmed = await api.currentUser();
    } catch {
      return;
    }
    if (id !== revision) return;
    if (confirmed.ok && confirmed.user.id === user.id) return;
    if (!confirmed.ok && !confirmed.unauthenticated) return;
    void controller.logout(true);
  }
  const signIn = (call) => controller.signInFlow(call);
  const controller = {
    getSnapshot: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    revalidateAfterSecurityChange() {
      // A pre-change read must never restore an identity whose session was revoked.
      const id = ++revision;
      readController?.abort();
      reading = null;
      publish(empty("loading"), id);
      return controller.restore();
    },
    restore() {
      if (
        ["authenticating", "signingOut"].includes(state.phase) ||
        state.source === "preview" ||
        state.errorAction === "logout"
      )
        return Promise.resolve({ ok: false, pending: true });
      if (reading) return reading;
      const previous = state.session;
      const id = ++revision;
      publish(
        // Keep mounted forms and file selections during focus/route checks.
        // Initial hydration and security mutations still block access.
        {
          ...state,
          phase: state.phase === "ready" ? "ready" : "loading",
          error: null,
          errorAction: null,
        },
        id,
      );
      const operation = enqueue(async () => {
        if (id !== revision) return cancelled();
        readController = new AbortController();
        try {
          const result = await api.currentUser({
            signal: readController.signal,
          });
          if (id !== revision) return cancelled();
          if (result.ok) return authenticated(result.user, "server", id);
          if (result.unauthenticated) {
            publish(
              {
                ...empty(),
                session: sessionReducer(previous, { type: "expire" }),
              },
              id,
            );
            return result;
          }
          return error(
            "We could not check your session. Try again.",
            "restore",
            id,
          );
        } catch {
          return error(
            "We could not check your session. Try again.",
            "restore",
            id,
          );
        } finally {
          readController = null;
        }
      }).finally(() => {
        if (reading === operation) reading = null;
      });
      reading = operation;
      return operation;
    },
    login(values) {
      return signIn(() => api.login(values));
    },
    googleSignIn(credential) {
      return signIn(() => api.googleSignIn(credential));
    },
    googleRegister(values) {
      return signIn(() => api.googleRegister(values));
    },
    // Shared sign-in flow: the server cookie is confirmed before the UI trusts it.
    signInFlow(call) {
      return mutate("authenticating", async (id) => {
        let result;
        try {
          result = await call();
          if (id !== revision) return cancelled();
          if (result.ok && result.needsRegistration) {
            publish(empty(), id);
            return result;
          }
          if (result.ok) {
            // Optimistic: the login response already carries the validated user,
            // so grant access now and confirm the cookie in the background.
            const granted = authenticated(result.user, "server", id);
            if (granted.ok) void confirmSignIn(result.user, id);
            return granted;
          }
        } catch {
          result = fail("Sign-in is unavailable. Please try again.");
        }
        try {
          const cleared = await api.logout();
          if (!cleared.ok)
            return error(
              "We could not confirm sign-out. Please try again.",
              "logout",
              id,
            );
        } catch {
          return error(
            "We could not confirm sign-out. Please try again.",
            "logout",
            id,
          );
        }
        publish(empty(), id);
        return id === revision ? result : cancelled();
      });
    },
    logout(expired = false) {
      return mutate("signingOut", async (id) => {
        try {
          const result = await api.logout();
          if (!result.ok)
            return error(
              "We could not confirm sign-out. Please try again.",
              "logout",
              id,
            );
          publish(
            {
              ...empty(),
              ...(expired
                ? { session: { status: "expired", user: null } }
                : {}),
            },
            id,
          );
          return id === revision ? { ok: true } : cancelled();
        } catch {
          return error(
            "We could not confirm sign-out. Please try again.",
            "logout",
            id,
          );
        }
      });
    },
    preview(produce) {
      return mutate("signingOut", async (id) => {
        try {
          const cleared = await api.logout();
          if (!cleared.ok)
            return error(
              "We could not confirm sign-out. Please try again.",
              "logout",
              id,
            );
          if (id !== revision) return cancelled();
          const result = await produce();
          if (id !== revision) return cancelled();
          if (!result.ok) {
            publish(empty(), id);
            return result;
          }
          return authenticated(result.user, "preview", id);
        } catch {
          return error(
            "We could not confirm sign-out. Please try again.",
            "logout",
            id,
          );
        }
      });
    },
    retry() {
      return state.errorAction === "logout"
        ? controller.logout()
        : controller.restore();
    },
  };
  return controller;
}
