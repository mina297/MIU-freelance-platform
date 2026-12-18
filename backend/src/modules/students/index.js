"use strict";

const { createStudentsRouter } = require("./students.routes");
const publicProfileLookup = require("./publicProfile.lookup");

module.exports = {
  router: createStudentsRouter(publicProfileLookup),
};
