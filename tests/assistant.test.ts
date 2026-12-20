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
import { demoJourney } from "../lib/demo";
import { evaluate } from "../lib/risk";
import {
  journeyFacts,
  misreadsNotStarted,
  statusReply,
} from "../lib/assistant-facts";
import type { Journey } from "../lib/types";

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

// ---- status answers for journeys that have not started -------------------

function notStartedJourney(now: Date): Journey {
  const j = demoJourney("owner", now);
  const at = (mins: number) =>
    new Date(now.getTime() + mins * 60000).toISOString();
  // First train leaves in two days at 15:15 IST; no live reports exist yet.
  const leaves = "2026-12-23T09:45:00.000Z";
  const base = {
    ...j,
    leg1: {
      ...j.leg1,
      departureAt: leaves,
      arrivalAt: "2026-12-23T14:00:00.000Z",
    },
    leg2: {
      ...j.leg2,
      departureAt: "2026-12-23T14:40:00.000Z",
      arrivalAt: at(4000),
    },
    first: {
      ...j.first,
      updatedAt: null,
      departureAt: leaves,
      arrivalAt: "2026-12-23T14:00:00.000Z",
    },
    second: {
      ...j.second,
      updatedAt: null,
      departureAt: "2026-12-23T14:40:00.000Z",
    },
  };
  return { ...base, decision: evaluate(base, now) };
}

test("a journey that has not started is described as not started, never stale", () => {
  const now = new Date("2026-12-21T02:00:00+05:30");
  const j = notStartedJourney(now);
  assert.equal(j.decision.pending, true);
  const facts = JSON.parse(journeyFacts([j], now)) as {
    journeys: Record<string, unknown>[];
  };
  const f = facts.journeys[0];
  assert.equal(f.status, "Not started yet");
  assert.equal(f.notStarted, true);
  assert.equal(f.dataIsStale, false);
  assert.equal(f.firstTrainLeaves, "23 Dec, 15:15");
  assert.equal(f.liveChecksBegin, "23 Dec, 15:05");
  assert.equal(
    statusReply([j], now),
    "Pune → Nashik Road: not started yet. Your first train leaves on 23 Dec at 15:15, and live checks begin at 15:05.",
  );
});

test("a model reply calling a not-started trip stale is replaced, a real stale warning is kept", () => {
  const now = new Date("2026-12-21T02:00:00+05:30");
  const pending = notStartedJourney(now);
  assert.equal(
    misreadsNotStarted(
      "We can't tell right now – the live data is missing or stale.",
      [pending],
      now,
    ),
    true,
  );
  assert.equal(
    misreadsNotStarted(
      "Data purana hai, abhi bata nahi sakte.",
      [pending],
      now,
    ),
    true,
  );
  assert.equal(
    misreadsNotStarted(
      "Not started yet: your train leaves 23 Dec at 15:15.",
      [pending],
      now,
    ),
    false,
  );
  // Under way and genuinely stale: the warning stands.
  const live = demoJourney("owner", now);
  const stale = {
    ...live,
    first: {
      ...live.first,
      updatedAt: new Date(now.getTime() - 30 * 60000).toISOString(),
    },
  };
  const underWay = { ...stale, decision: evaluate(stale, now) };
  assert.equal(underWay.decision.stale, true);
  assert.equal(underWay.decision.pending, false);
  assert.equal(
    misreadsNotStarted("The live data is missing or stale.", [underWay], now),
    false,
  );
});

test("answers use the connection as it stands now, not an older stored decision", () => {
  const now = new Date("2026-12-21T02:00:00+05:30");
  const fresh = notStartedJourney(now);
  // Saved before `pending` existed: an unknown status with stale data.
  const stored: Journey = {
    ...fresh,
    decision: {
      ...fresh.decision,
      status: "uncertain",
      stale: true,
      pending: undefined,
      reason:
        "Train updates are missing or over 8 minutes old. We cannot reliably assess this connection.",
    },
  };
  const facts = JSON.parse(journeyFacts([stored], now)) as {
    journeys: Record<string, unknown>[];
  };
  assert.equal(facts.journeys[0].status, "Not started yet");
  assert.equal(facts.journeys[0].dataIsStale, false);
  assert.match(statusReply([stored], now), /not started yet/);
  assert.equal(
    misreadsNotStarted(
      "Your connection is currently marked as Waiting for updates and the live data is stale.",
      [stored],
      now,
    ),
    true,
  );
});
