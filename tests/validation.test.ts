import { test } from "node:test";
import assert from "node:assert/strict";
import { journeySchema } from "../lib/validation";
const at = (mins: number) => new Date(Date.now() + mins * 60000).toISOString();
function valid() {
  return {
    leg1: {
      number: "12124",
      name: "Train one",
      from: "Pune",
      fromCode: "PUNE",
      to: "Kalyan",
      toCode: "KYN",
      departureAt: at(10),
      arrivalAt: at(100),
    },
    leg2: {
      number: "12109",
      name: "Train two",
      from: "Kalyan",
      fromCode: "KYN",
      to: "Nashik",
      toCode: "NK",
      departureAt: at(150),
      arrivalAt: at(250),
    },
    transferMinutes: 10,
    extraBuffer: 5,
    alertsEnabled: true,
  };
}
test("valid two-leg input is accepted and codes normalized", () => {
  const data = valid();
  data.leg1.toCode = "kyn";
  assert.equal(journeySchema.parse(data).leg1.toCode, "KYN");
});
test("different interchange stations are rejected", () => {
  const data = valid();
  data.leg2.fromCode = "CSMT";
  assert.equal(journeySchema.safeParse(data).success, false);
});
test("impossible scheduled connection is rejected", () => {
  const data = valid();
  data.leg2.departureAt = at(50);
  assert.equal(journeySchema.safeParse(data).success, false);
});
test("overnight full dates are accepted", () => {
  const data = valid();
  data.leg1.departureAt = at(500);
  data.leg1.arrivalAt = at(1500);
  data.leg2.departureAt = at(1600);
  data.leg2.arrivalAt = at(1800);
  assert.equal(journeySchema.safeParse(data).success, true);
});
test("invalid train IDs and unbounded transfer times are rejected", () => {
  const data = valid();
  data.leg1.number = "12abc";
  data.transferMinutes = 500;
  assert.equal(journeySchema.safeParse(data).success, false);
});
