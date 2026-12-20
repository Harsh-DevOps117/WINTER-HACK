import { GetParameterCommand, SSMClient } from "@aws-sdk/client-ssm";
import { z } from "zod";
import type { Alternative, Journey, Leg, Observation } from "./types";
let keyPromise: Promise<string> | undefined;
async function key() {
  if (process.env.RAILKIT_API_KEY) return process.env.RAILKIT_API_KEY;
  if (!keyPromise)
    keyPromise = (async () => {
      if (!process.env.RAILKIT_SECRET_PARAMETER)
        throw new Error("RailKit key is not configured.");
      const response = await new SSMClient({}).send(
        new GetParameterCommand({
          Name: process.env.RAILKIT_SECRET_PARAMETER,
          WithDecryption: true,
        }),
      );
      if (!response.Parameter?.Value)
        throw new Error("RailKit secret is empty.");
      return response.Parameter.Value;
    })();
  try {
    return await keyPromise;
  } catch (e) {
    keyPromise = undefined;
    throw e;
  }
}
async function request(path: string): Promise<unknown> {
  const response = await fetch(`https://api.railkit.in${path}`, {
    headers: { "x-api-key": await key(), accept: "application/json" },
    signal: AbortSignal.timeout(10000),
    cache: "no-store",
  });
  if (!response.ok)
    throw new Error(`RailKit returned HTTP ${response.status}.`);
  const envelope = z
    .object({ success: z.boolean(), data: z.unknown() })
    .parse(await response.json());
  if (!envelope.success)
    throw new Error("RailKit could not return this train record.");
  return envelope.data;
}
const months = [
  "jan",
  "feb",
  "mar",
  "apr",
  "may",
  "jun",
  "jul",
  "aug",
  "sep",
  "oct",
  "nov",
  "dec",
];
export function istDate(value: string) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(value));
}
export function apiDate(iso: string) {
  const [y, m, d] = istDate(iso).split("-");
  return `${d}-${m}-${y}`;
}
export function parseReportedAt(raw: unknown): string | null {
  if (typeof raw !== "string" || !raw.trim()) return null;
  const clean = raw.trim().replace(/\s+IST$/i, "");
  if (/(?:Z|[+-]\d\d:\d\d)$/.test(clean)) {
    const n = Date.parse(clean);
    return Number.isFinite(n) ? new Date(n).toISOString() : null;
  }
  let match = clean.match(
    /^(\d{1,2})[- ]([A-Za-z]{3})[- ](\d{4})[ ,T]+(\d{1,2}):(\d{2})(?::(\d{2}))?$/,
  );
  if (match) {
    const month = months.indexOf(match[2].toLowerCase()) + 1;
    if (!month) return null;
    return safeISO(
      `${match[3]}-${String(month).padStart(2, "0")}-${match[1].padStart(2, "0")}T${match[4].padStart(2, "0")}:${match[5]}:${match[6] || "00"}+05:30`,
    );
  }
  match = clean.match(
    /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?$/,
  );
  if (match)
    return safeISO(
      `${match[1]}-${match[2]}-${match[3]}T${match[4]}:${match[5]}:${match[6] || "00"}+05:30`,
    );
  return null;
}
function safeISO(raw: string) {
  const value = Date.parse(raw);
  return Number.isFinite(value) ? new Date(value).toISOString() : null;
}
export function parseStopTime(raw: unknown, reference: string): string | null {
  if (typeof raw !== "string") return null;
  const match = raw
    .trim()
    .match(/^(\d{1,2}):(\d{2})(?:\s+(\d{1,2})[- ]([A-Za-z]{3}))?$/);
  if (!match || Number(match[1]) > 23 || Number(match[2]) > 59) return null;
  const refDate = istDate(reference);
  let date = refDate;
  if (match[3]) {
    const month = months.indexOf(match[4].toLowerCase()) + 1;
    if (!month) return null;
    const year = Number(refDate.slice(0, 4));
    const choices = [year - 1, year, year + 1]
      .map((y) =>
        safeISO(
          `${y}-${String(month).padStart(2, "0")}-${match[3].padStart(2, "0")}T${match[1].padStart(2, "0")}:${match[2]}:00+05:30`,
        ),
      )
      .filter((x): x is string => !!x);
    return (
      choices.sort(
        (a, b) =>
          Math.abs(Date.parse(a) - Date.parse(reference)) -
          Math.abs(Date.parse(b) - Date.parse(reference)),
      )[0] || null
    );
  }
  return safeISO(`${date}T${match[1].padStart(2, "0")}:${match[2]}:00+05:30`);
}
const time = z
  .object({
    scheduled: z.string().optional(),
    actual: z.string().nullable().optional(),
    delay: z.union([z.string(), z.number()]).optional(),
  })
  .passthrough();
const stop = z
  .object({
    stationCode: z.string(),
    platform: z.union([z.string(), z.number()]).nullable().optional(),
    status: z.string().optional(),
    arrival: time.optional(),
    departure: time.optional(),
  })
  .passthrough();
const live = z
  .object({
    lastUpdate: z.string().nullable().optional(),
    statusNote: z.string().optional(),
    timeline: z.array(stop),
  })
  .passthrough();
const info = z.object({
  route: z.array(
    z.object({
      stnCode: z.string(),
      day: z.union([z.string(), z.number()]),
      departure: z.string().optional(),
    }),
  ),
});
export function reportedDelay(raw: unknown): number | null {
  if (typeof raw === "number" && Number.isFinite(raw) && raw >= 0) return raw;
  if (typeof raw !== "string" || !raw.trim()) return null;
  if (/^on\s*time$/i.test(raw.trim())) return 0;
  const hm = raw.trim().match(/^(\d+):(\d+)$/);
  if (hm) return Number(hm[1]) * 60 + Number(hm[2]);
  const mins = raw.trim().match(/^(\d+)\s*(?:mins?\.?|minutes?)?$/i);
  return mins ? Number(mins[1]) : null;
}
function estimate(value: z.infer<typeof time> | undefined, reference: string) {
  const actual = parseStopTime(value?.actual, reference);
  if (actual) return actual;
  const scheduled = parseStopTime(value?.scheduled, reference) || reference;
  const delay = reportedDelay(value?.delay) || 0;
  return new Date(Date.parse(scheduled) + delay * 60000).toISOString();
}
async function observation(
  leg: Leg,
  interchange: string,
): Promise<Observation> {
  // The tracking API needs the date at the train's origin, not the boarding date.
  const schedule = info.parse(
    await request(`/api/v1/trains/${leg.number}/info`),
  );
  const boarding = schedule.route.find((s) => s.stnCode === leg.fromCode);
  if (!boarding)
    throw new Error("Boarding station is not on the selected train route.");
  const day = Number(boarding.day);
  if (!Number.isInteger(day) || day < 1)
    throw new Error("Train origin day is unavailable.");
  const origin = new Date(`${istDate(leg.departureAt)}T12:00:00+05:30`);
  origin.setTime(origin.getTime() - (day - 1) * 86400000);
  const data = live.parse(
    await request(
      `/api/v1/trains/${leg.number}/live/${apiDate(origin.toISOString())}`,
    ),
  );
  const target = data.timeline.find((s) => s.stationCode === interchange);
  if (!target)
    throw new Error("The interchange stop is unavailable in the live record.");
  const note = (data.statusNote || "").toLowerCase();
  const relevant =
    interchange === leg.toCode ? target.arrival : target.departure;
  // Scheduled-only times are not live forecasts. Missing delays must never imply on time.
  const hasForecast =
    !!parseStopTime(
      relevant?.actual,
      interchange === leg.toCode ? leg.arrivalAt : leg.departureAt,
    ) || reportedDelay(relevant?.delay) !== null;
  return {
    updatedAt: hasForecast ? parseReportedAt(data.lastUpdate) : null,
    arrivalAt: estimate(target.arrival, leg.arrivalAt),
    departureAt: estimate(target.departure, leg.departureAt),
    platform: target.platform ? String(target.platform) : undefined,
    cancelled: note.includes("cancelled"),
    departed: target.status === "passed",
  };
}
export async function refreshLive(journey: Journey): Promise<Journey> {
  if (process.env.TRAIN_PROVIDER !== "railkit")
    throw new Error("Live provider is disabled.");
  const results = await Promise.allSettled([
    observation(journey.leg1, journey.leg1.toCode),
    observation(journey.leg2, journey.leg2.fromCode),
  ]);
  // Preserve the actual upstream timestamps on failure. Fetch time is not data freshness.
  const first =
    results[0].status === "fulfilled" ? results[0].value : journey.first;
  const second =
    results[1].status === "fulfilled" ? results[1].value : journey.second;
  if (results.every((r) => r.status === "rejected"))
    console.warn("Both train observations unavailable", {
      journeyId: journey.id,
    });
  let alternatives: Alternative[] = [];
  if (
    !first.cancelled &&
    Date.parse(journey.leg2.departureAt) - Date.now() < 2 * 3600000
  ) {
    try {
      alternatives = await findAlternatives(journey, first);
    } catch {
      console.warn("Alternatives unavailable", { journeyId: journey.id });
    }
  }
  return { ...journey, first, second, alternatives };
}
async function findAlternatives(
  j: Journey,
  first: Observation,
): Promise<Alternative[]> {
  const departureReference = first.arrivalAt;
  const search = z
    .array(
      z.object({
        train_no: z.string(),
        train_name: z.string(),
        from_time: z.string(),
        to_time: z.string(),
      }),
    )
    .parse(
      await request(
        `/api/v1/trains/between/${j.leg2.fromCode}/${j.leg2.toCode}?date=${apiDate(departureReference)}`,
      ),
    );
  const board = z
    .object({
      trains: z.array(
        z.object({
          trainNo: z.string(),
          platform: z.string().nullable().optional(),
          cancelled: z.boolean().nullable().optional(),
          departure: time,
          arrival: time.optional(),
        }),
      ),
    })
    .parse(await request(`/api/v1/stations/${j.leg2.fromCode}/live?hrs=8`));
  const candidates: Alternative[] = [];
  for (const train of search) {
    if (train.train_no === j.leg2.number) continue;
    const entry = board.trains.find((t) => t.trainNo === train.train_no);
    if (!entry || entry.cancelled !== false) continue; // Null is unknown, never a verified service.
    const departureAt = estimate(entry.departure, departureReference);
    let arrivalAt = parseStopTime(train.to_time, departureAt);
    if (!arrivalAt) continue;
    if (Date.parse(arrivalAt) < Date.parse(departureAt))
      arrivalAt = new Date(Date.parse(arrivalAt) + 86400000).toISOString();
    candidates.push({
      number: train.train_no,
      name: train.train_name,
      departureAt,
      arrivalAt,
      platform: entry.platform || undefined,
      verified: true,
    });
  }
  return candidates;
}

export async function searchTrainOptions(
  fromCode: string,
  toCode: string,
  date: string,
): Promise<Leg[]> {
  if (process.env.TRAIN_PROVIDER !== "railkit")
    throw new Error("Live train search is not configured.");
  const rows = z
    .array(
      z.object({
        train_no: z.string().regex(/^\d{5}$/),
        train_name: z.string(),
        from_time: z.string(),
        to_time: z.string(),
        from_stn_name: z.string().optional(),
        to_stn_name: z.string().optional(),
      }),
    )
    .parse(
      await request(
        `/api/v1/trains/between/${fromCode}/${toCode}?date=${date.split("-").reverse().join("-")}`,
      ),
    );
  const results = await Promise.allSettled(
    rows.slice(0, 4).map(async (row) => {
      const schedule = info.parse(
        await request(`/api/v1/trains/${row.train_no}/info`),
      );
      const fromIndex = schedule.route.findIndex((s) => s.stnCode === fromCode);
      const toIndex = schedule.route.findIndex(
        (s, i) => i > fromIndex && s.stnCode === toCode,
      );
      if (fromIndex < 0 || toIndex < 0) throw new Error("Incomplete route.");
      const dayDifference =
        Number(schedule.route[toIndex].day) -
        Number(schedule.route[fromIndex].day);
      if (!Number.isInteger(dayDifference) || dayDifference < 0)
        throw new Error("Unknown route day offsets.");
      const departureAt = parseStopTime(
        row.from_time,
        `${date}T12:00:00+05:30`,
      );
      if (!departureAt) throw new Error("No departure time.");
      const arrivalReference = new Date(
        Date.parse(`${date}T12:00:00+05:30`) + dayDifference * 86400000,
      ).toISOString();
      const arrivalAt = parseStopTime(row.to_time, arrivalReference);
      if (!arrivalAt || Date.parse(arrivalAt) <= Date.parse(departureAt))
        throw new Error("Invalid train dates.");
      return {
        number: row.train_no,
        name: row.train_name,
        from: row.from_stn_name || fromCode,
        fromCode,
        to: row.to_stn_name || toCode,
        toCode,
        departureAt,
        arrivalAt,
      };
    }),
  );
  return results.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
}
