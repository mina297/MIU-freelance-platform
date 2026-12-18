export function submitButtonDisabled(state, disableWhileSubmitting) {
  return (
    state.remainingSeconds > 0 || (disableWhileSubmitting && state.pending)
  );
}

export function createAuthSubmission({
  now = Date.now,
  schedule = setTimeout,
  cancel = clearTimeout,
  successCooldownSeconds = 0,
} = {}) {
  let state = { pending: false, errors: {}, message: "", remainingSeconds: 0 };
  let deadline = 0;
  let timer;
  const listeners = new Set();
  const publish = (patch) => {
    state = { ...state, ...patch };
    listeners.forEach((listener) => listener());
  };
  function tick() {
    cancel(timer);
    const remainingSeconds = Math.max(0, Math.ceil((deadline - now()) / 1000));
    if (remainingSeconds !== state.remainingSeconds)
      publish({ remainingSeconds });
    if (remainingSeconds > 0 && listeners.size)
      timer = schedule(tick, Math.min(1000, deadline - now()));
  }
  return {
    getSnapshot: () => state,
    subscribe(listener) {
      listeners.add(listener);
      tick();
      return () => {
        listeners.delete(listener);
        if (!listeners.size) cancel(timer);
      };
    },
    async submit(action, values) {
      tick();
      if (state.pending || state.remainingSeconds > 0) return { ignored: true };
      publish({ pending: true, errors: {}, message: "" });
      let result;
      try {
        result = await action(values);
      } catch {
        result = {
          ok: false,
          errors: { form: "Something went wrong. Please try again." },
        };
      }
      if (!result || typeof result !== "object")
        result = {
          ok: false,
          errors: { form: "Something went wrong. Please try again." },
        };
      if (
        result.code === "RATE_LIMITED" &&
        Number.isFinite(result.retryAfterSeconds)
      )
        deadline =
          now() + Math.max(1, Math.min(86400, result.retryAfterSeconds)) * 1000;
      if (result.ok === true && successCooldownSeconds > 0)
        deadline = now() + successCooldownSeconds * 1000;
      publish({
        pending: false,
        errors: result.errors ?? {},
        message: result.message ?? "",
      });
      tick();
      return result;
    },
  };
}
