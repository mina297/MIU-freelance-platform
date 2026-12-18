"use strict";

/**
 * Stand-in for Member 1's public profile lookup.
 *
 * Member 1 owns visibility and privacy checks and will supply a function that
 * returns only the approved public student fields, or null when the profile is
 * missing or unpublished. Until that lands, this module provides the same
 * contract from fictional records so the route and its tests can be built.
 *
 * Replace the body of `getPublicStudentSummary` with Member 1's function. The
 * route does not change: it depends only on the contract
 *   (studentId: string) => Promise<PublicStudentSummary | null>
 *
 * The records below intentionally include private and unpublished data so tests
 * can prove that nothing beyond the approved fields is ever returned.
 */

/** The approved public fields. Anything else must never leave the lookup. */
const PUBLIC_SUMMARY_FIELDS = Object.freeze([
  "id",
  "displayName",
  "headline",
  "skills",
  "ratingSummary",
]);

const FICTIONAL_STUDENT_RECORDS = Object.freeze([
  {
    id: "m5_sample_student_nour",
    published: true,
    displayName: "Nour El-Sayed",
    headline: "Graphic Design • Year 4",
    skills: ["Branding", "Figma", "Illustration"],
    ratingSummary: {
      average: 4.9,
      count: 32,
      distribution: [
        { stars: 5, count: 29 },
        { stars: 4, count: 3 },
        { stars: 3, count: 0 },
        { stars: 2, count: 0 },
        { stars: 1, count: 0 },
      ],
    },
    // Private account data: must never appear in a public response.
    email: "nour.private@example.invalid",
    phone: "+20 000 000 0000",
    nationalId: "00000000000000",
    verificationStatus: "approved",
  },
  {
    id: "m5_sample_student_karim",
    published: true,
    displayName: "Karim Hassan",
    headline: "Computer Science • Year 3",
    skills: ["React", "JavaScript", "Tailwind CSS", "Node.js"],
    ratingSummary: {
      average: 4.7,
      count: 11,
      distribution: [
        { stars: 5, count: 8 },
        { stars: 4, count: 2 },
        { stars: 3, count: 1 },
        { stars: 2, count: 0 },
        { stars: 1, count: 0 },
      ],
    },
    email: "karim.private@example.invalid",
    phone: "+20 000 000 0001",
    nationalId: "00000000000001",
    verificationStatus: "approved",
  },
  {
    id: "student_001",
    published: true,
    displayName: "Salma Farid",
    headline: "Web Development • Year 3",
    skills: ["React", "Responsive Design", "Figma"],
    ratingSummary: {
      average: 4.8,
      count: 6,
      distribution: [
        { stars: 5, count: 5 },
        { stars: 4, count: 1 },
        { stars: 3, count: 0 },
        { stars: 2, count: 0 },
        { stars: 1, count: 0 },
      ],
    },
    email: "salma.private@example.invalid",
    phone: "+20 000 000 0003",
    nationalId: "00000000000003",
    verificationStatus: "approved",
  },
  {
    id: "student_002",
    published: true,
    displayName: "Omar Nabil",
    headline: "Graphic Design • Year 2",
    skills: ["Figma", "Content Writing"],
    ratingSummary: { average: 0, count: 0, distribution: [] },
    email: "omar.private@example.invalid",
    phone: "+20 000 000 0004",
    nationalId: "00000000000004",
    verificationStatus: "approved",
  },
  {
    id: "m5_sample_student_unpublished",
    published: false,
    displayName: "Hidden Student",
    headline: "Draft profile",
    skills: ["Draft"],
    ratingSummary: { average: 0, count: 0, distribution: [] },
    email: "hidden.private@example.invalid",
    phone: "+20 000 000 0002",
    nationalId: "00000000000002",
    verificationStatus: "pending",
  },
]);

function toPublicSummary(record) {
  return {
    id: record.id,
    displayName: record.displayName,
    headline: record.headline,
    skills: [...record.skills],
    ratingSummary: {
      average: record.ratingSummary.average,
      count: record.ratingSummary.count,
      distribution: record.ratingSummary.distribution.map((entry) => ({
        stars: entry.stars,
        count: entry.count,
      })),
    },
  };
}

/**
 * @param {string} studentId
 * @returns {Promise<object | null>} approved public fields, or null when the
 * profile does not exist or is not published.
 */
async function getPublicStudentSummary(studentId) {
  const record = FICTIONAL_STUDENT_RECORDS.find(
    (entry) => entry.id === studentId,
  );
  if (!record || record.published !== true) return null;
  return toPublicSummary(record);
}

module.exports = { getPublicStudentSummary, PUBLIC_SUMMARY_FIELDS };
