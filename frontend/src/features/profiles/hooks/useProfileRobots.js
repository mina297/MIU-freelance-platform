import { useEffect } from "react";

// Metadata only; it does not add visible elements or alter the page layout.
export function useProfileRobots(indexable = false, enabled = true) {
  useEffect(() => {
    if (!enabled) return;
    let meta = document.head.querySelector('meta[name="robots"]');
    const previous = meta?.getAttribute("content");
    const created = !meta;
    if (!meta) {
      meta = document.createElement("meta");
      meta.name = "robots";
      document.head.append(meta);
    }
    meta.content = indexable ? "index, follow" : "noindex, nofollow, noarchive";
    return () => {
      if (created) meta.remove();
      else if (previous === null) meta.removeAttribute("content");
      else meta.content = previous;
    };
  }, [indexable, enabled]);
}
