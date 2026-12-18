/**
 * Combines the API's public summary with the rest of the profile page content.
 * The summary is authoritative for the name, headline, skills and rating. A
 * student the page has no other content for gets an empty shell, so every
 * existing section falls back to its own "nothing added yet" wording.
 */

const EMPTY_DISTRIBUTION = [5, 4, 3, 2, 1].map((stars) => ({
  stars,
  count: 0,
}));

export function emptyStudentContent(summary) {
  return {
    profile: {
      id: summary.id,
      role: "student",
      displayName: summary.displayName,
      firstName: summary.displayName.split(" ")[0],
      headline: "",
      fieldOfStudy: "",
      yearLabel: "",
      shortBio: "",
      aboutParagraphs: [],
      skills: [],
      availability: "",
      rateEGP: null,
      location: "",
      languages: [],
      verified: false,
      communityNote: "",
      profileImage: "",
      profileImageAlt: "",
      links: [],
      completedJobsCount: 0,
      portfolioItemIds: [],
      completedProjectIds: [],
    },
    portfolioItems: [],
    reviews: [],
    completedProjects: [],
  };
}

export function composePublicStudentData(localData, summary) {
  const base = localData ?? emptyStudentContent(summary);
  return {
    ...base,
    profile: {
      ...base.profile,
      displayName: summary.displayName,
      headline: summary.headline || base.profile.headline || "",
      skills: summary.skills,
      ratingSummary: {
        average: summary.ratingSummary.average,
        count: summary.ratingSummary.count,
        distribution: summary.ratingSummary.distribution ?? EMPTY_DISTRIBUTION,
      },
    },
  };
}
