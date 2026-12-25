import test from "node:test";
import assert from "node:assert/strict";
import { Distribution, factors, irr, TRIALS } from "./distribution";
import { solve } from "./simulation";

test("the same seed reproduces paths, and local downside is shared within a market", () => {
  const a = factors(73, "tampa", "1"),
    copy = factors(73, "tampa", "1"),
    neighbor = factors(73, "tampa", "2"),
    other = factors(73, "nashville", "2");
  let shared = 0,
    separate = 0,
    vacancy = 0,
    exit = 0;
  for (let i = 0; i < TRIALS; i++) {
    const x = a(),
      y = neighbor(),
      z = other();
    assert.deepEqual(x, copy());
    assert.equal(x.rate, z.rate);
    shared += x.rent * y.rent;
    separate += x.rent * z.rent;
    vacancy += x.rent * x.vacancy;
    exit += x.rate * x.exit;
  }
  assert.ok((shared - separate) / TRIALS > 0.15);
  assert.ok(separate / TRIALS > 0.1);
  assert.ok(vacancy / TRIALS < -0.5);
  assert.ok(exit / TRIALS > 0.6);
});
test("one cash series must pass all hurdles, with the next dollar failing", () => {
  const draw = { debt: 1, pvDebt: 1, maxLoan: 1000, net: 130, pv: 120 };
  const draws = [
    draw,
    { ...draw, maxLoan: 50 },
    { ...draw, pv: 90 },
    { ...draw, net: 75 },
  ];
  const project = (p: number) => ({ seniorLoan: p / 2, totalEquity: p / 2 });
  assert.deepEqual(solve(draws, project, 200, 50), {
    offer: 100,
    atOffer: 50,
    nextDollar: 25,
  });
  assert.equal(solve(draws, project, 200, 100).offer, 75);
  assert.equal(solve(draws, project, 60, 50).offer, 60);
  assert.equal(solve([{ ...draw, pv: -1 }], project, 200, 1).offer, 0);
});
test("loss and NPV denominators include trials without a unique IRR", () => {
  const d = new Distribution();
  d.add(Float64Array.of(-100, 120), 1, 1 / 1.1, false);
  d.add(Float64Array.of(-100, -20), 1, 1 / 1.1, true);
  const s = d.result(100);
  assert.equal(s.loss, 50);
  assert.equal(s.hit, 50);
  assert.equal(s.joint, 50);
  assert.equal(s.breach, 50);
  assert.equal(s.tailLoss, 120);
  assert.equal(s.meanLoss, 60);
  assert.equal(s.missingIrr, 1);
  assert.equal(irr(Float64Array.of(-100, 230, -132), 1), null);
});
