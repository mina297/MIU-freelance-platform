import { fetchOwnServerProfile } from "./remoteStudentProfile.js";
import { saveRemoteSettings } from "./serverSettings.js";

const allowed = {
  language: ["en", "ar"],
  appearance: ["light", "dark", "system"],
};
export function createAccountPreferences({
  initial = { language: "en", appearance: "light" },
  apply = () => {},
  load = fetchOwnServerProfile,
  save = (patch) => saveRemoteSettings("preferences", patch, { patch: true }),
} = {}) {
  let account = null,
    generation = 0,
    view = { ...initial },
    confirmed = { ...initial };
  let revisions = { language: 0, appearance: 0 },
    retry = null;
  let snapshot = { error: null };
  const listeners = new Set();
  const publish = (error) => {
    snapshot = { error };
    listeners.forEach((fn) => fn());
  };
  const valid = (patch) =>
    Object.keys(patch).length > 0 &&
    Object.entries(patch).every(([key, value]) =>
      allowed[key]?.includes(value),
    );
  const applyView = (patch) => {
    view = { ...view, ...patch };
    apply(view);
  };
  async function restore() {
    const started = generation,
      before = { ...revisions };
    try {
      const profile = await load();
      if (started !== generation) return;
      if (!profile || profile.id !== account)
        throw new Error(
          "Could not load your profile. Check your connection and retry.",
        );
      const stored =
        profile.data.preferences ?? profile.data.settings?.preferences;
      const patch = stored
        ? Object.fromEntries(
            Object.entries(stored).filter(([key, value]) =>
              allowed[key]?.includes(value),
            ),
          )
        : {};
      confirmed = { ...confirmed, ...patch };
      const untouched = Object.fromEntries(
        Object.entries(patch).filter(([key]) => revisions[key] === before[key]),
      );
      if (Object.keys(untouched).length) applyView(untouched);
    } catch (error) {
      if (
        started === generation &&
        Object.keys(before).every((key) => revisions[key] === before[key])
      ) {
        retry = restore;
        publish(error.message);
      }
    }
  }
  const controller = {
    getSnapshot: () => snapshot,
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    getValues: () => ({ ...view }),
    connect(id) {
      if (account === id) return;
      account = id;
      generation++;
      revisions = { language: 0, appearance: 0 };
      confirmed = { ...view };
      retry = null;
      publish(null);
      if (id) void restore();
    },
    preview(patch) {
      if (valid(patch)) {
        Object.keys(patch).forEach((key) => revisions[key]++);
        applyView(patch);
      }
    },
    accept(value) {
      const patch = Object.fromEntries(
        Object.entries(value).filter(([key, item]) =>
          allowed[key]?.includes(item),
        ),
      );
      confirmed = { ...confirmed, ...patch };
    },
    async change(patch) {
      if (!valid(patch)) return { ok: false };
      const before = { ...view },
        started = generation;
      const tokens = Object.fromEntries(
        Object.keys(patch).map((key) => [key, ++revisions[key]]),
      );
      applyView(patch);
      retry = null;
      publish(null);
      if (!account) return { ok: true, local: true };
      try {
        const result = await save(patch);
        if (started !== generation) return { ok: false, cancelled: true };
        controller.accept(result);
        return { ok: true };
      } catch (error) {
        if (started !== generation) return { ok: false, cancelled: true };
        const rollback = Object.fromEntries(
          Object.keys(patch)
            .filter((key) => revisions[key] === tokens[key])
            .map((key) => [key, confirmed[key] ?? before[key]]),
        );
        if (Object.keys(rollback).length) {
          applyView(rollback);
          retry = () => controller.change(patch);
          publish(error.message || "Could not save changes. Please retry.");
        }
        return { ok: false };
      }
    },
    retry() {
      return retry?.();
    },
  };
  return controller;
}
