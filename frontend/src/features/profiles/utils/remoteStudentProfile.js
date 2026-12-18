import { securityRequest } from "../../auth/securityApi.js";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isServerProfileId(id) {
  return typeof id === "string" && UUID.test(id);
}

const text = (value) => (typeof value === "string" ? value : "");
const list = (value) =>
  Array.isArray(value) ? value.filter((v) => typeof v === "string") : [];

/** Maps a backend profile response into the student profile view shape. */
export function toStudentProfileData(remote) {
  const data = remote.data ?? {};
  const displayName = text(remote.displayName);
  return {
    profile: {
      id: remote.id,
      role: "student",
      displayName,
      firstName: displayName.split(" ")[0] ?? "",
      headline: text(data.headline),
      fieldOfStudy: text(data.fieldOfStudy),
      yearLabel: text(data.yearLabel),
      shortBio: text(data.shortBio),
      aboutParagraphs: text(data.about)
        .split(/\n\s*\n/)
        .map((p) => p.trim())
        .filter(Boolean),
      skills: list(data.skills),
      availability: text(data.availability),
      rateEGP: typeof data.rateEGP === "number" ? data.rateEGP : null,
      location: text(data.location),
      languages: list(data.languages),
      verified: remote.verified === true,
      communityNote: "",
      profileImage: null,
      profileImageAlt: "",
      links: list(data.links).map((url, index) => ({
        id: `link-${index}`,
        type: "website",
        label: url,
        urlDisplay: url.replace(/^https:\/\//, ""),
      })),
      ratingSummary: { average: 0, count: 0, distribution: [] },
      completedJobsCount: 0,
      portfolioItemIds: [],
      completedProjectIds: [],
    },
    portfolioItems: [],
    reviews: [],
    completedProjects: [],
  };
}

/** Loads a server-stored student profile (own profile first, then public). */
export async function fetchStudentProfile(id) {
  const own = await securityRequest("/users/me/profile");
  if (own?.ok && own.profile?.id === id) return own.profile;
  const visible = await securityRequest(`/profiles/${encodeURIComponent(id)}`);
  return visible?.ok ? visible.profile : null;
}
