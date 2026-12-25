import assert from "node:assert/strict";
import test from "node:test";
import { categoryNames, getTaxonomy, refreshTaxonomy, skillNames } from "./taxonomy.js";
import { validateProject } from "../projects/projectCreation.js";
import { validateService } from "../services/serviceFormModel.js";

test("forms accept every category and skill the server lists, and a failed load is retried", async () => {
  const choice = { categoryId: "data_analysis", requiredSkillIds: ["excel"], skillIds: ["excel"] };
  assert.ok(validateProject(choice).categoryId, "unknown until the server lists it");

  await refreshTaxonomy(async () => ({ ok: false }));
  assert.equal(getTaxonomy().categories.length, 3);

  await refreshTaxonomy(async () => ({
    ok: true,
    data: {
      categories: [{ id: "data_analysis", label: "Data Analysis" }],
      skills: [{ id: "excel", label: "Excel" }],
    },
  }));
  assert.equal(categoryNames.get("data_analysis"), "Data Analysis");
  assert.equal(skillNames.get("excel"), "Excel");
  for (const errors of [validateProject(choice), validateService(choice)]) {
    assert.equal(errors.categoryId, undefined);
    assert.equal(errors.requiredSkillIds ?? errors.skillIds, undefined);
  }
});
