"use strict";

const { Router } = require("express");

/** One response for every unavailable profile, so callers cannot tell a missing profile from an unpublished one. */
const PROFILE_NOT_FOUND_BODY = Object.freeze({
  error: Object.freeze({
    code: "PROFILE_NOT_FOUND",
    message: "Student profile not found.",
  }),
});

const SERVER_ERROR_BODY = Object.freeze({
  error: Object.freeze({
    code: "INTERNAL_ERROR",
    message: "Something went wrong. Please try again.",
  }),
});

const STUDENT_ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;

function sendNotFound(res) {
  res.status(404).json(PROFILE_NOT_FOUND_BODY);
}

/**
 * Public student summary routes. Visible to signed-out visitors: no
 * authentication is required and no private account records are read here.
 *
 * @param {{ getPublicStudentSummary: (id: string) => Promise<object | null> }} deps
 */
function createStudentsRouter({ getPublicStudentSummary }) {
  const router = Router();

  router.get("/:id/summary", async (req, res) => {
    const { id } = req.params;
    if (!STUDENT_ID_PATTERN.test(id)) return sendNotFound(res);

    try {
      const summary = await getPublicStudentSummary(id);
      if (!summary) return sendNotFound(res);
      // Returned unchanged: the lookup owns which fields are public.
      return res.status(200).json(summary);
    } catch (error) {
      console.error("Public student summary lookup failed:", error.message);
      return res.status(500).json(SERVER_ERROR_BODY);
    }
  });

  return router;
}

module.exports = { createStudentsRouter, PROFILE_NOT_FOUND_BODY };
