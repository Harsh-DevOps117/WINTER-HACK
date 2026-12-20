import { test } from "node:test";
import assert from "node:assert/strict";
import {
  basicInterpret,
  findStationMentions,
  parseDate,
  parseTime,
  withinWeek,
} from "../lib/assistant-basic";
import { findStation } from "../lib/stations";
import { approximatePath, journeyPath } from "../lib/route-path";

const today = "2026-12-21";
const ctx = { hasJourneys: true };

test("English plan with an explicit change station", () => {
  const r = basicInterpret(
    "Pune to Nashik Road via Kalyan tomorrow",
    today,
    ctx,
  );
  assert.equal(r.intent, "plan");
  assert.deepEqual([r.from, r.via, r.to], ["PUNE", "KYN", "NK"]);
  assert.equal(r.date, "2026-12-22");
});

test("Hinglish plan with the change station named after the word hoke", () => {
  const r = basicInterpret(
    "kal pune se nashik jaana hai, kalyan hoke",
    today,
    ctx,
  );
  assert.deepEqual([r.from, r.via, r.to], ["PUNE", "KYN", "NK"]);
  assert.equal(r.date, "2026-12-22");
});

test("two stations without a change ask where to change", () => {
  const r = basicInterpret("Mumbai to Nashik", today, ctx);
  assert.equal(r.intent, "plan");
  assert.equal(r.from, "CSMT");
  assert.equal(r.via, null);
  assert.equal(r.to, "NK");
  assert.match(r.reply, /change trains/);
});

test("station codes count only in capitals, so ordinary words are not stations", () => {
  assert.deepEqual(
    findStationMentions("PUNE KYN NK").map((h) => h.station.code),
    ["PUNE", "KYN", "NK"],
  );
  assert.deepEqual(findStationMentions("st and sa are words"), []);
});

test("status and explanation questions are recognised", () => {
  assert.equal(
    basicInterpret("Will I make my connection?", today, ctx).intent,
    "status",
  );
  assert.equal(
    basicInterpret("Will I make my connection?", today, { hasJourneys: false })
      .intent,
    "other",
  );
  assert.equal(
    basicInterpret("How do you decide a risk?", today, ctx).intent,
    "explain",
  );
});

test("relative and written dates stay within the next week", () => {
  assert.equal(parseDate("today", today), today);
  assert.equal(parseDate("parso", today), "2026-12-23");
  assert.equal(parseDate("on 24 Dec", today), "2026-12-24");
  assert.equal(parseDate("on 2 Jan", today), null);
  assert.equal(withinWeek("2026-12-28", today), null);
  assert.equal(withinWeek("2026-12-27", today), "2026-12-27");
  assert.equal(parseTime("after 6:30 pm"), "18:30");
  assert.equal(parseTime("no time here"), null);
});

test("stations resolve by code, name and common alias", () => {
  assert.equal(findStation("kyn")?.code, "KYN");
  assert.equal(findStation("Bombay")?.code, "CSMT");
  assert.equal(findStation("Bangalore")?.code, "SBC");
  assert.equal(findStation("Nashik Road Jn")?.code, "NK");
  assert.equal(findStation("x"), undefined);
});

test("the demo route follows hand-placed waypoints over the ghats", () => {
  const path = approximatePath("PUNE", "KYN", "NK")!;
  assert.equal(path.source, "approximate");
  assert.equal(path.via.code, "KYN");
  assert.ok(path.leg1.length > 5 && path.leg2.length > 5);
  assert.deepEqual(path.leg1.at(-1), path.leg2[0]);
  assert.equal(approximatePath("PUNE", "ZZZ", "NK"), null);
});

test("live route data is used when available and bundled data otherwise", async () => {
  const live = await journeyPath("PUNE", "KYN", "NK", async (from, to) => ({
    stations: [
      { code: from, name: from, lat: 18.5, lon: 73.8 },
      { code: to, name: to, lat: 19.2, lon: 73.1 },
    ],
  }));
  assert.equal(live?.source, "railkit");
  assert.equal(live?.via.name, "Kalyan");
  const fallback = await journeyPath("PUNE", "KYN", "NK", async () => {
    throw new Error("provider down");
  });
  assert.equal(fallback?.source, "approximate");
});
