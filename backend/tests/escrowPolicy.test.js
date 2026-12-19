const assert = require("node:assert/strict");
const { describe, test } = require("node:test");
const { ESCROW_TRANSITIONS, splitInstallments, platformFee, studentPayout, canTransition, assertTransition } = require("../src/modules/payments/escrowPolicy");

describe("funding split", () => {
  test("an even price splits into two equal instalments", () => {
    assert.deepEqual(splitInstallments(220000), { initialPiastres: 110000, remainingPiastres: 110000 });
  });

  test("an odd piastre goes to the first instalment and the parts always add up", () => {
    assert.deepEqual(splitInstallments(10001), { initialPiastres: 5001, remainingPiastres: 5000 });
    assert.deepEqual(splitInstallments(1), { initialPiastres: 1, remainingPiastres: 0 });
    for (const total of [2, 3, 99, 12345, 2147483647]) {
      const { initialPiastres, remainingPiastres } = splitInstallments(total);
      assert.equal(initialPiastres + remainingPiastres, total);
      assert.ok(initialPiastres >= remainingPiastres);
    }
  });

  test("a zero, negative, fractional or non-numeric amount is refused", () => {
    for (const bad of [0, -5, 1.5, "100", null, undefined, NaN]) assert.throws(() => splitInstallments(bad), RangeError);
  });
});

describe("platform fee", () => {
  test("the fee is 10% of the agreed price and the payout is the rest", () => {
    assert.equal(platformFee(220000), 22000);
    assert.equal(studentPayout(220000), 198000);
  });

  test("a fraction of a piastre rounds half up, and fee plus payout equals the price", () => {
    assert.equal(platformFee(5), 1); // 0.5 rounds up
    assert.equal(platformFee(4), 0); // 0.4 rounds down
    assert.equal(platformFee(15), 2); // 1.5 rounds up
    for (const total of [1, 5, 99, 101, 12345]) assert.equal(platformFee(total) + studentPayout(total), total);
  });

  test("an invalid amount is refused", () => {
    for (const bad of [0, -1, 2.5, "1000"]) assert.throws(() => platformFee(bad), RangeError);
  });
});

describe("escrow state machine", () => {
  test("held funds can be put up for release, refunded or disputed", () => {
    for (const to of ["RELEASE_PENDING", "REFUNDED", "DISPUTED"]) assert.equal(canTransition("HELD", to), true);
  });

  test("release is only reachable through release pending or a settled dispute", () => {
    assert.equal(canTransition("HELD", "RELEASED"), false);
    assert.equal(canTransition("RELEASE_PENDING", "RELEASED"), true);
    assert.equal(canTransition("DISPUTED", "RELEASED"), true);
    assert.equal(canTransition("RELEASE_PENDING", "REFUNDED"), false);
  });

  test("released and refunded are final", () => {
    for (const from of ["RELEASED", "REFUNDED"]) {
      for (const to of Object.keys(ESCROW_TRANSITIONS)) assert.equal(canTransition(from, to), false);
    }
  });

  test("unknown states and a move to itself are refused", () => {
    assert.equal(canTransition("NOPE", "HELD"), false);
    assert.equal(canTransition("HELD", "HELD"), false);
    assert.equal(canTransition("__proto__", "HELD"), false);
    assert.throws(() => assertTransition("RELEASED", "HELD"), RangeError);
    assert.doesNotThrow(() => assertTransition("HELD", "DISPUTED"));
  });
});
