import { useEffect, useSyncExternalStore } from "react";
import {
  marketplaceCategories,
  marketplaceSkills,
} from "../../data/fixtures/marketplace.js";
import { loadTaxonomy } from "../../api/discoveryApi.js";

// The server owns the category and skill lists. The built-in lists are its base seed
// and are used only until (or unless) the server's own lists arrive.
let taxonomy = Object.freeze({
  categories: marketplaceCategories,
  skills: marketplaceSkills,
});
export const categoryNames = new Map();
export const skillNames = new Map();
const listeners = new Set();
let loading = null;

function indexNames() {
  for (const [names, rows] of [
    [categoryNames, taxonomy.categories],
    [skillNames, taxonomy.skills],
  ])
    for (const { id, label } of rows) names.set(id, label);
}
indexNames();

export const getTaxonomy = () => taxonomy;

/** Loads the server's lists once per visit; a failed load is tried again next time. */
export function refreshTaxonomy(load = loadTaxonomy) {
  loading ??= load().then((result) => {
    if (!result.ok || !result.data.categories.length || !result.data.skills.length) {
      loading = null;
      return;
    }
    taxonomy = Object.freeze(result.data);
    indexNames();
    listeners.forEach((listener) => listener());
  });
  return loading;
}

function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Current lists; the component re-renders when the server's lists arrive. */
export function useTaxonomy() {
  useEffect(() => {
    void refreshTaxonomy();
  }, []);
  return useSyncExternalStore(subscribe, getTaxonomy, getTaxonomy);
}
