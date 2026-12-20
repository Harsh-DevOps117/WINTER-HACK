import { test } from "node:test";
import assert from "node:assert/strict";
import {
  evaluate,
  advance,
  shouldAlert,
  feasibleAlternatives,
} from "../lib/risk";
import { demoJourney } from "../lib/demo";
import { makeAlert } from "../lib/notifications";
const now = new Date("2026-12-20T12:00:00Z");
const at = (n: number) => new Date(now.getTime() + n * 60000).toISOString();
const seed = () => demoJourney("test-owner", now);
test("fresh negative margin is at risk and includes different-platform allowance", () => {
  const j = seed();
  const d = evaluate(j, now);
  assert.equal(d.status, "at-risk");
  assert.equal(d.transferMax, 18);
  assert.equal(d.marginMinutes, -9);
});
test("missing platform expands uncertainty instead of guessing same platform", () => {
  const j = seed();
  j.first.platform = undefined;
  assert.equal(evaluate(j, now).transferMax, 21);
});
test("same platform removes platform allowance", () => {
  const j = seed();
  j.second.platform = j.first.platform;
  assert.equal(evaluate(j, now).transferMax, 13);
});
test("old update means uncertain with no reassuring margin", () => {
  const j = seed();
  j.first.updatedAt = at(-9);
  const d = evaluate(j, now);
  assert.equal(d.status, "uncertain");
  assert.equal(d.marginMinutes, null);
});
test("missing and invalid first-train timestamps are uncertain", () => {
  for (const value of [null, "broken"]) {
    const j = seed();
    j.first.updatedAt = value;
    assert.equal(evaluate(j, now).status, "uncertain");
  }
});
test("an invalid connecting-train timestamp is uncertain", () => {
  const j = seed();
  j.second.updatedAt = "broken";
  assert.equal(evaluate(j, now).status, "uncertain");
});
test("future upstream timestamps are rejected", () => {
  const j = seed();
  j.first.updatedAt = at(3);
  assert.equal(evaluate(j, now).status, "uncertain");
});
test("cancelled first train invalidates the whole trip", () => {
  const j = seed();
  j.first.cancelled = true;
  assert.equal(evaluate(j, now).status, "cancelled");
  assert.deepEqual(
    feasibleAlternatives(j.alternatives, j.first, evaluate(j, now), now),
    [],
  );
});
test("reported departure is missed only with fresh data", () => {
  const j = seed();
  j.second.departed = true;
  assert.equal(evaluate(j, now).status, "missed");
  j.second.updatedAt = at(-20);
  assert.equal(evaluate(j, now).status, "uncertain");
});
test("past estimated departure is uncertain rather than a confirmed missed connection", () => {
  const j = seed();
  j.second.departureAt = at(-1);
  assert.equal(evaluate(j, now).status, "uncertain");
});
test("safe and tight connections use the conservative transfer bound", () => {
  const j = seed();
  j.first.arrivalAt = at(30);
  j.second.departureAt = at(60);
  assert.equal(evaluate(j, now).status, "safe");
  j.second.departureAt = at(50);
  assert.equal(evaluate(j, now).status, "tight");
});
test("identical source observations cannot manufacture two confirmations", () => {
  let j = seed();
  j.riskReadings = 0;
  j.lastSignature = undefined;
  const first = advance(j, now);
  assert.equal(first.notify, false);
  j = first.journey;
  const second = advance(j, now);
  assert.equal(second.notify, false);
  assert.equal(second.journey.riskReadings, 1);
});
test("two distinct observations confirm a risk", () => {
  const j = seed();
  j.riskReadings = 0;
  const first = advance(j, now);
  first.journey.first.updatedAt = at(0);
  const second = advance(first.journey, now);
  assert.equal(second.notify, true);
});
test("imminent connection alerts without waiting for confirmation", () => {
  const j = seed();
  j.riskReadings = 0;
  j.second.departureAt = at(8);
  assert.equal(shouldAlert(j, evaluate(j, now), now), true);
});
test("same-status alerts are cooled down for fifteen minutes", () => {
  const j = seed();
  j.lastAlertStatus = "at-risk";
  j.lastAlertAt = at(-10);
  assert.equal(shouldAlert(j, evaluate(j, now), now), false);
  j.lastAlertAt = at(-16);
  assert.equal(shouldAlert(j, evaluate(j, now), now), true);
});
test("alerts respect per-journey opt-out and stopped monitoring", () => {
  const j = seed();
  j.alertsEnabled = false;
  assert.equal(shouldAlert(j, evaluate(j, now), now), false);
  j.alertsEnabled = true;
  j.active = false;
  assert.equal(shouldAlert(j, evaluate(j, now), now), false);
});
test("stale data only alerts close to departure", () => {
  const j = seed();
  j.first.updatedAt = at(-15);
  assert.equal(shouldAlert(j, evaluate(j, now), now), false);
  j.second.departureAt = at(20);
  assert.equal(shouldAlert(j, evaluate(j, now), now), true);
});
test("alternatives must be verified and leave enough time to transfer", () => {
  const j = seed();
  j.alternatives = [
    ...j.alternatives,
    { ...j.alternatives[0], number: "12345", departureAt: at(55) },
    {
      ...j.alternatives[0],
      number: "12346",
      departureAt: at(80),
      verified: false,
    },
  ];
  const results = feasibleAlternatives(
    j.alternatives,
    j.first,
    evaluate(j, now),
    now,
  );
  assert.deepEqual(
    results.map((a) => a.number),
    ["11025", "12137"],
  );
});
test("stale observations suppress feasible-service claims", () => {
  const j = seed();
  j.first.updatedAt = at(-9);
  assert.deepEqual(
    feasibleAlternatives(j.alternatives, j.first, evaluate(j, now), now),
    [],
  );
});
test("recovery clears accumulated risk readings", () => {
  const j = seed();
  j.first.arrivalAt = at(10);
  const result = advance(j, now);
  assert.equal(result.journey.riskReadings, 0);
  assert.equal(result.notify, false);
});

test("a connection the traveller made is not reported as missed", () => {
  const j = seed();
  j.first.arrivalAt = at(-20);
  j.second.departureAt = at(-2);
  j.second.departed = true;
  const d = evaluate(j, now);
  assert.equal(d.status, "safe");
  assert.equal(d.marginMinutes, 8);
  assert.equal(shouldAlert(j, d, now), false);
});
test("a connection that left before the traveller could change is missed", () => {
  for (const arrival of [-1, 5]) {
    const j = seed();
    j.first.arrivalAt = at(arrival);
    j.second.departureAt = at(-3);
    j.second.departed = true;
    const d = evaluate(j, now);
    assert.equal(d.status, "missed");
    assert.equal(shouldAlert(j, d, now), true);
  }
});
test("a connecting train with no live report yet is judged on its timetable", () => {
  const j = seed();
  j.second.updatedAt = null;
  j.second.departureAt = at(90); // a never-confirmed estimate is not trusted
  const d = evaluate(j, now);
  assert.equal(d.scheduleBased, true);
  assert.equal(d.stale, false);
  assert.equal(d.status, "at-risk");
  assert.equal(d.marginMinutes, -9);
  assert.match(d.reason, /timetable/);
  j.first.arrivalAt = at(20);
  assert.equal(evaluate(j, now).status, "safe");
});
test("a stale connecting-train report is not replaced by its timetable", () => {
  const j = seed();
  j.second.updatedAt = at(-20);
  const d = evaluate(j, now);
  assert.equal(d.scheduleBased, false);
  assert.equal(d.status, "uncertain");
});
test("a journey that has not started is pending, without a patchy-data alert", () => {
  const j = seed();
  j.first.updatedAt = null;
  j.first.departureAt = at(10);
  j.second.departureAt = at(20);
  const d = evaluate(j, now);
  assert.equal(d.status, "uncertain");
  assert.equal(d.pending, true);
  assert.match(d.reason, /not started/);
  assert.equal(shouldAlert(j, d, now), false);
});
test("an all-clear is sent once after a warning", () => {
  const j = seed();
  j.first.arrivalAt = at(10);
  j.lastAlertStatus = "at-risk";
  j.lastAlertAt = at(-5);
  const first = advance(j, now);
  assert.equal(first.notify, true);
  assert.equal(first.journey.lastAlertStatus, "safe");
  const alert = makeAlert(first.journey, false, now);
  assert.equal(alert.title, "Your connection is back on track");
  assert.doesNotMatch(alert.message, /No verified alternative/);
  first.journey.first.updatedAt = at(0);
  assert.equal(advance(first.journey, now).notify, false);
});
test("a connection hovering at the edge of tight does not trigger an all-clear", () => {
  const j = seed();
  j.first.arrivalAt = at(39); // 59 - 39 - 18 = 2 minutes to spare
  j.lastAlertStatus = "at-risk";
  j.lastAlertAt = at(-5);
  const d = evaluate(j, now);
  assert.equal(d.status, "tight");
  assert.equal(shouldAlert(j, d, now), false);
});
test("a patchy-data alert is held back right after another warning", () => {
  const j = seed();
  j.first.updatedAt = at(-15);
  j.second.departureAt = at(20);
  j.lastAlertStatus = "at-risk";
  j.lastAlertAt = at(-5);
  assert.equal(shouldAlert(j, evaluate(j, now), now), false);
  j.lastAlertAt = at(-16);
  assert.equal(shouldAlert(j, evaluate(j, now), now), true);
});
