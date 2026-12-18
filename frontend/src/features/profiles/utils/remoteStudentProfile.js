import { securityRequest } from "../../auth/securityApi.js";
import {
  profileCache,
  profileKey,
  profileAccountId,
  profileSessionGeneration,
  beginProfilePreview,
  endProfilePreview,
  getProfilePreview,
} from "./profileCache.js";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isServerProfileId(id) {
  return typeof id === "string" && UUID.test(id);
}

// Lets mounted profile views reload after the owner saves to the backend.
let revision = 0;
const listeners = new Set();
export const serverProfileRevision = {
  subscribe(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  getSnapshot: () => revision,
  bump() {
    revision += 1;
    listeners.forEach((listener) => listener());
  },
};

const text = (value) => (typeof value === "string" ? value : "");
const list = (value) =>
  Array.isArray(value) ? value.filter((v) => typeof v === "string") : [];

function linkRecord(url, index) {
  let type = "website";
  try {
    const host = new URL(url).hostname.replace(/^www\./, "");
    if (host === "github.com") type = "github";
    else if (host.endsWith("linkedin.com")) type = "linkedin";
  } catch {
    // Server links are validated HTTPS URLs; keep the generic type otherwise.
  }
  return {
    id: `link-${index}`,
    type,
    label:
      type === "github"
        ? "GitHub"
        : type === "linkedin"
          ? "LinkedIn"
          : "Website",
    urlDisplay: url.replace(/^https:\/\//, ""),
    href: url,
  };
}

/** Maps a backend profile response into the profile shape the pages render. */
export function toViewProfile(remote) {
  const data = remote.data ?? {};
  const displayName = text(remote.displayName);
  const isStudent = remote.role === "STUDENT";
  return {
    id: remote.id,
    role: isStudent ? "student" : "client",
    displayName,
    firstName: displayName.split(" ")[0] ?? "",
    headline: text(data.headline),
    shortBio: text(data.shortBio),
    aboutParagraphs: text(data.about)
      .split(/\n\s*\n/)
      .map((p) => p.trim())
      .filter(Boolean),
    experience: text(data.experience),
    location: text(data.location),
    verified: remote.verified === true,
    searchIndexable: remote.searchIndexable === true,
    allowClientMessages: remote.allowClientMessages === true,
    presence: remote.presence ?? {},
    profileImage: `/api/v1/profiles/${encodeURIComponent(remote.id)}/image?v=${remote.version ?? 0}-${revision}`,
    profileImageAlt: "",
    links: list(data.links).map(linkRecord),
    ...(isStudent
      ? {
          fieldOfStudy: text(data.fieldOfStudy),
          yearLabel: text(data.yearLabel),
          skills: list(data.skills),
          availability: text(data.availability),
          rateEGP: typeof data.rateEGP === "number" ? data.rateEGP : null,
          languages: list(data.languages),
          communityNote: "",
          ratingSummary: { average: 0, count: 0, distribution: [] },
          completedJobsCount: 0,
          portfolioItemIds: [],
          completedProjectIds: [],
        }
      : {
          organizationName: text(data.organizationName),
          projectHistoryIds: [],
        }),
  };
}

/** Maps a backend student profile into the full student profile page data. */
export function toStudentProfileData(remote) {
  return {
    profile: toViewProfile(remote),
    portfolioItems: [],
    reviews: [],
    completedProjects: [],
  };
}

/** Loads the signed-in account's own profile (includes version and isPublic). */
export async function fetchOwnServerProfile() {
  const own = await fetchProfileResult(profileAccountId(), true);
  return own?.ok ? own.profile : null;
}

/** Loads a server-stored student profile (own profile first, then public). */
export function getCachedProfile(id, own = false) {
  if (own && id !== profileAccountId()) return null;
  return (
    (own ? getProfilePreview(id) : null) ??
    profileCache.peek(profileKey(id, own))
  );
}

export function getConfirmedProfile(id) {
  return id === profileAccountId()
    ? profileCache.peek(profileKey(id, true))
    : null;
}

export async function fetchProfileResult(id, own = false, options = {}) {
  const request = async () => {
    const result = await securityRequest(
      own ? "/users/me/profile" : `/profiles/${encodeURIComponent(id)}`,
    );
    return result.ok &&
      (!result.profile ||
        typeof result.profile !== "object" ||
        (id && result.profile.id !== id))
      ? {
          ok: false,
          status: 502,
          errors: {
            form: "Could not load your profile. Check your connection and retry.",
          },
        }
      : result;
  };
  // No private cache before a server-confirmed account exists (also supports isolated tests).
  if (own && (!id || id !== profileAccountId())) return request();
  return profileCache.read(profileKey(id, own), request, options);
}

export async function fetchStudentProfile(id, own = false) {
  const result = await fetchProfileResult(id, own);
  return result?.ok ? result.profile : null;
}

/**
 * Converts edited profile fields into the backend allowlist. Only keys present
 * in the patch are written; everything else keeps its stored value.
 */
export function toServerData(existingData, patch) {
  const next = { ...(existingData ?? {}) };
  for (const key of [
    "headline",
    "shortBio",
    "location",
    "availability",
    "experience",
    "fieldOfStudy",
    "yearLabel",
    "organizationName",
    "skills",
    "languages",
    "rateEGP",
  ])
    if (key in patch) next[key] = patch[key];
  if ("aboutParagraphs" in patch)
    next.about = patch.aboutParagraphs.join("\n\n");
  if ("links" in patch) {
    const urls = patch.links.map((link) => link.href);
    if (urls.some((url) => !/^https:\/\//i.test(url)))
      throw new Error("Links must start with https://.");
    next.links = urls;
  }
  return next;
}

/** Saves the owner's profile; resolves with the backend result. */
export async function saveServerProfile({
  version,
  isPublic,
  data,
  identity,
  optimistic = false,
}) {
  const owner = profileAccountId();
  const generation = profileSessionGeneration();
  const previous = owner ? profileCache.peek(profileKey(owner, true)) : null;
  const preview =
    optimistic && previous
      ? beginProfilePreview(owner, {
          ...previous,
          profile: {
            ...previous.profile,
            data,
            isPublic,
            ...(identity
              ? { displayName: `${identity.firstName} ${identity.lastName}` }
              : {}),
          },
        })
      : null;
  if (preview) serverProfileRevision.bump();
  const result = await securityRequest("/users/me/profile", {
    data,
    isPublic,
    version,
    ...(identity ? { identity } : {}),
  });
  if (generation !== profileSessionGeneration())
    return { ok: false, cancelled: true };
  if (preview) endProfilePreview(owner, preview);
  if (result?.ok) {
    if (owner && result.profile?.id === owner)
      profileCache.put(profileKey(owner, true), result);
    if (owner) {
      profileCache.invalidate(profileKey(owner));
      profileCache.invalidate(`portfolio:public:${owner}`);
    }
    serverProfileRevision.bump();
  } else if (owner) {
    // Roll back the display now; an ambiguous response may still have committed.
    serverProfileRevision.bump();
    if (result.status !== 400)
      void fetchProfileResult(owner, true, { force: true }).then(() => {
        if (generation === profileSessionGeneration())
          serverProfileRevision.bump();
      });
  }
  return result;
}
