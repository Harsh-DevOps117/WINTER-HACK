// Offline understanding for the assistant. Used when the AI service is not
// configured or unavailable, and as a deterministic baseline in tests.
import { STATIONS, type Station } from "./stations";

export type Intent = "plan" | "status" | "explain" | "other";
export type Interpretation = {
  intent: Intent;
  reply: string;
  from: string | null;
  via: string | null;
  to: string | null;
  viaSuggested: boolean;
  date: string | null;
  time: string | null;
};

const MONTHS = [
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

/** Adds whole days to an IST calendar date (YYYY-MM-DD). */
export function addDays(date: string, days: number) {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Keeps dates the search can use: today through six days ahead. */
export function withinWeek(date: string | null, today: string) {
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  return date >= today && date <= addDays(today, 6) ? date : null;
}

export function parseDate(text: string, today: string): string | null {
  const t = text.toLowerCase();
  if (/\b(day after tomorrow|parso|parson)\b/.test(t)) return addDays(today, 2);
  if (/\b(tomorrow|tmrw|kal)\b/.test(t)) return addDays(today, 1);
  if (/\b(today|tonight|aaj|abhi)\b/.test(t)) return today;
  const iso = t.match(/\b(\d{4})-(\d{2})-(\d{2})\b/);
  if (iso) return withinWeek(`${iso[1]}-${iso[2]}-${iso[3]}`, today);
  const named = t.match(
    /\b(\d{1,2})(?:st|nd|rd|th)?\s*(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b/,
  );
  const numeric = t.match(/\b(\d{1,2})[/.](\d{1,2})\b/);
  const day = named ? Number(named[1]) : numeric ? Number(numeric[1]) : 0;
  const month = named
    ? MONTHS.indexOf(named[2]) + 1
    : numeric
      ? Number(numeric[2])
      : 0;
  if (!day || month < 1 || month > 12) return null;
  const year = Number(today.slice(0, 4));
  for (const y of [year, year + 1]) {
    const candidate = `${y}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    const ok = withinWeek(candidate, today);
    if (ok) return ok;
  }
  return null;
}

export function parseTime(text: string): string | null {
  const m = text
    .toLowerCase()
    .match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b|\b(\d{1,2}):(\d{2})\b/);
  if (!m) return null;
  let hour = Number(m[1] ?? m[4]);
  const minute = Number(m[2] ?? m[5] ?? 0);
  if (m[3] === "pm" && hour < 12) hour += 12;
  if (m[3] === "am" && hour === 12) hour = 0;
  if (hour > 23 || minute > 59) return null;
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

type Hit = { station: Station; start: number; end: number };
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const needles = STATIONS.flatMap((s) =>
  [s.name, ...(s.aliases ?? [])].map((n) => ({ n: n.toLowerCase(), s })),
).sort((a, b) => b.n.length - a.n.length);

/** Station mentions in reading order. Codes count only when written in capitals. */
export function findStationMentions(text: string): Hit[] {
  const hits: Hit[] = [];
  const lower = text.toLowerCase();
  const taken = (start: number, end: number) =>
    hits.some((h) => start < h.end && end > h.start);
  for (const { n, s } of needles) {
    const re = new RegExp(`(^|[^a-z])(${escape(n)})(?![a-z])`, "g");
    for (const m of lower.matchAll(re)) {
      const start = m.index! + m[1].length;
      const end = start + m[2].length;
      if (!taken(start, end)) hits.push({ station: s, start, end });
    }
  }
  for (const m of text.matchAll(/\b[A-Z]{2,5}\b/g)) {
    const s = STATIONS.find((x) => x.code === m[0]);
    const start = m.index!;
    if (s && !taken(start, start + m[0].length))
      hits.push({ station: s, start, end: start + m[0].length });
  }
  const unique: Hit[] = [];
  for (const h of hits.sort((a, b) => a.start - b.start))
    if (!unique.some((u) => u.station.code === h.station.code)) unique.push(h);
  return unique;
}

const VIA_BEFORE = /(via|through|change at|changing at|change in|change)\s*$/;
const VIA_AFTER =
  /^\s*(hoke|ho ke|ho kar|hokar|se change|pe change|par change|me change|mein change|change|badal)/;

export function basicInterpret(
  text: string,
  today: string,
  context: { hasJourneys: boolean },
): Interpretation {
  const t = text.toLowerCase();
  const base = {
    from: null,
    via: null,
    to: null,
    viaSuggested: false,
    date: parseDate(text, today),
    time: parseTime(text),
  };
  const hits = findStationMentions(text);
  if (hits.length >= 2) {
    const viaHit = hits.find(
      (h) =>
        VIA_BEFORE.test(t.slice(Math.max(0, h.start - 16), h.start)) ||
        VIA_AFTER.test(t.slice(h.end, h.end + 16)),
    );
    const rest = hits.filter((h) => h !== viaHit);
    const [from, via, to] = viaHit
      ? [rest[0], viaHit, rest.at(-1)]
      : hits.length >= 3
        ? [hits[0], hits[1], hits[2]]
        : [hits[0], undefined, hits[1]];
    const names = [from, via, to].map((h) => h?.station.name ?? null);
    return {
      ...base,
      intent: "plan",
      from: from?.station.code ?? null,
      via: via?.station.code ?? null,
      to: to && to !== from ? to.station.code : null,
      reply: via
        ? `${names[0]} to ${names[2]}, changing at ${names[1]}.`
        : `${names[0]} to ${names[2]}. Where would you like to change trains?`,
    };
  }
  const explainQuestion =
    /(how (do|does|is|are)|kaise|why|kyu|what (does|is|are)|kya (hai|hota)|matlab)/.test(
      t,
    ) &&
    /(work|decide|alert|tight|risk|uncertain|waiting|fog mode|plan b|status|email)/.test(
      t,
    ) &&
    !/\b(my|mera|meri|mere|mujhe|i)\b/.test(t);
  if (explainQuestion)
    return {
      ...base,
      intent: "explain",
      reply:
        "Fog Mode checks both trains every 5 minutes, compares the gap with your walking time and buffer, and emails you only when a risk is confirmed by two updates, with the next train you could take.",
    };
  if (
    context.hasJourneys &&
    /(status|risk|make it|miss|late|delay|connection|safe|platform|plan b|alternative|next train|kya|pahunch|kitna|time)/.test(
      t,
    )
  )
    return {
      ...base,
      intent: "status",
      reply: "",
    };
  return {
    ...base,
    intent: "other",
    reply:
      "I can plan a two-train journey (try “Pune to Nashik Road via Kalyan tomorrow”) or tell you how your tracked connection is doing.",
  };
}
