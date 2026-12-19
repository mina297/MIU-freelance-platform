import test from "node:test";
import assert from "node:assert/strict";
import { parseAdminUserRow, roleLabel, statusActions, statusLabel } from "./adminUsersModel.js";

const row = { id: "u1", name: "Sara Ali", email: "sara@example.test", role: "STUDENT", accountStatus: "ACTIVE", verificationStatus: "APPROVED", createdAt: "2026-12-01T00:00:00.000Z" };

test("a directory row keeps the server values and falls back safely", () => {
  assert.deepEqual(parseAdminUserRow(row), row);
  assert.equal(parseAdminUserRow({ ...row, name: "" }).name, "sara@example.test");
  assert.equal(parseAdminUserRow({ ...row, verificationStatus: "???" }).verificationStatus, null);
  assert.equal(parseAdminUserRow({ ...row, createdAt: 5 }).createdAt, null);
});

test("a row with an unknown role or status, or no id or email, is rejected", () => {
  for (const bad of [null, "x", { ...row, role: "OWNER" }, { ...row, accountStatus: "GONE" }, { ...row, id: "" }, { ...row, email: "" }])
    assert.equal(parseAdminUserRow(bad), null);
});

test("labels are the readable names", () => {
  assert.equal(roleLabel("ADMIN"), "Super Admin");
  assert.equal(statusLabel("SUSPENDED"), "Suspended");
});

test("only active and suspended non-admin accounts can be changed", () => {
  const actions = (patch) => statusActions({ ...row, ...patch }).map((a) => a.status);
  assert.deepEqual(actions({}), ["SUSPENDED", "BANNED"]);
  assert.deepEqual(actions({ accountStatus: "SUSPENDED" }), ["ACTIVE", "BANNED"]);
  assert.deepEqual(actions({ accountStatus: "BANNED" }), []);
  assert.deepEqual(actions({ accountStatus: "DEACTIVATED" }), []);
  assert.deepEqual(actions({ role: "ADMIN" }), []);
  assert.deepEqual(statusActions(null), []);
});
