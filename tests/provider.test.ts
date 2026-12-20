import { test } from "node:test";
import assert from "node:assert/strict";
import { apiDate, parseReportedAt, parseStopTime } from "../lib/provider";
test("railway report timestamp is parsed explicitly in IST", () =>
  assert.equal(
    parseReportedAt("20-Dec-2026 18:00 IST"),
    "2026-12-20T12:30:00.000Z",
  ));
test("date and time without timezone is never interpreted as server local time", () =>
  assert.equal(
    parseReportedAt("2026-12-20 18:00"),
    "2026-12-20T12:30:00.000Z",
  ));
test("empty and unsupported timestamps stay unknown", () => {
  assert.equal(parseReportedAt(""), null);
  assert.equal(parseReportedAt("now"), null);
  assert.equal(parseReportedAt(undefined), null);
});
test("UTC timestamps retain the source timezone", () =>
  assert.equal(
    parseReportedAt("2026-12-20T12:00:00Z"),
    "2026-12-20T12:00:00.000Z",
  ));
test("railway dates use IST at UTC day boundaries", () =>
  assert.equal(apiDate("2026-12-20T20:00:00Z"), "21-12-2026"));
test("overnight stop dates use their explicit calendar day", () =>
  assert.equal(
    parseStopTime("00:15 21-Dec", "2026-12-20T18:00:00Z"),
    "2026-12-20T18:45:00.000Z",
  ));
test("new year stop dates resolve to nearest year", () =>
  assert.equal(
    parseStopTime("00:15 01-Jan", "2026-12-31T18:00:00Z"),
    "2026-12-31T18:45:00.000Z",
  ));
test("unknown and malformed station times are not valid forecasts", () => {
  assert.equal(parseStopTime("SRC", "2026-12-20T00:00:00Z"), null);
  assert.equal(parseStopTime("25:90", "2026-12-20T00:00:00Z"), null);
});
import { reportedDelay } from "../lib/provider";
test("missing delay never becomes an on-time forecast", () => {
  assert.equal(reportedDelay(""), null);
  assert.equal(reportedDelay(undefined), null);
  assert.equal(reportedDelay("--"), null);
  assert.equal(reportedDelay("On Time"), 0);
  assert.equal(reportedDelay("00:00"), 0);
  assert.equal(reportedDelay("01:15"), 75);
  assert.equal(reportedDelay("21 Mins."), 21);
});
import { arrivalFromDuration } from "../lib/provider";
test("SDK search duration resolves an overnight selected-station journey in IST", () => {
  assert.equal(
    arrivalFromDuration("2026-12-20T17:30:00.000Z", "01:00", "02:00 hrs"),
    "2026-12-20T19:30:00.000Z",
  );
});
test("ambiguous or contradictory search duration requires route-day lookup", () => {
  assert.equal(
    arrivalFromDuration("2026-12-20T17:30:00.000Z", "02:00", "02:00 hrs"),
    null,
  );
  assert.equal(
    arrivalFromDuration("2026-12-20T17:30:00.000Z", "01:00", "26:00 hrs"),
    null,
  );
  assert.equal(
    arrivalFromDuration("2026-12-20T17:30:00.000Z", "01:00", "unknown"),
    null,
  );
});
