import { securityRequest } from "../../auth/securityApi.js";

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
    label: type === "github" ? "GitHub" : type === "linkedin" ? "LinkedIn" : "Website",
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
    profileImage: null,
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
      : { organizationName: text(data.organizationName), projectHistoryIds: [] }),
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
  const own = await securityRequest("/users/me/profile");
  return own?.ok ? own.profile : null;
}

/** Loads a server-stored student profile (own profile first, then public). */
export async function fetchStudentProfile(id) {
  const own = await fetchOwnServerProfile();
  if (own?.id === id) return own;
  const visible = await securityRequest(`/profiles/${encodeURIComponent(id)}`);
  return visible?.ok ? visible.profile : null;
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
  if ("aboutParagraphs" in patch) next.about = patch.aboutParagraphs.join("\n\n");
  if ("links" in patch) {
    const urls = patch.links.map((link) => link.href);
    if (urls.some((url) => !/^https:\/\//i.test(url)))
      throw new Error("Links must start with https://.");
    next.links = urls;
  }
  return next;
}

/** Saves the owner's profile; resolves with the backend result. */
export async function saveServerProfile({ version, isPublic, data }) {
  const result = await securityRequest("/users/me/profile", {
    data,
    isPublic,
    version,
  });
  if (result?.ok) serverProfileRevision.bump();
  return result;
}
