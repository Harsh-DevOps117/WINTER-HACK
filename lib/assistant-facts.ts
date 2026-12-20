// What the assistant is told about Fog Mode and about the traveller's own journeys.
// Pure (no server-only imports) so it can be unit tested.
import { time, dateLabel, statusLabel } from "./format";
import { evaluate } from "./risk";
import type { Decision, Journey } from "./types";

/** Live checks start this many minutes before the first train's departure. */
export const LIVE_CHECK_LEAD_MINUTES = 10;

export const FACTS = `Fog Mode facts. Spare time = second train's departure − first train's arrival − transfer time. Transfer time = the traveller's walking time + personal buffer + 5 minutes when platforms differ (8 when unknown). Checked every 5 minutes. Statuses: "Looking good" = 10 or more minutes spare. "Tight" = 0 to 9 minutes spare; shown in the app, never emailed. "At risk" = negative spare time (the gap is shorter than the transfer time), and an email needs two separate updates agreeing, or departure within 10 minutes. "Waiting for updates" = live data missing or older than 8 minutes once the journey is under way; never guessed as on time. "Not started yet" = the first train has not left; live checks begin ${LIVE_CHECK_LEAD_MINUTES} minutes before it does. Emails only if alerts are on, at most one per status every 15 minutes, plus one all-clear if things recover. Plan B = later trains from the interchange that the live station board shows running and that leave after the transfer time.`;

const when = (iso: string) => `${dateLabel(iso)}, ${time(iso)}`;
/**
 * The connection as it stands now, worked out the same way the dashboard does.
 * A stored decision can predate fields such as `pending`, and is not refreshed
 * for trips that have not started, so it is not used for answers.
 */
const current = (j: Journey, now: Date): Decision => evaluate(j, now);
const checksStart = (departureAt: string) =>
  new Date(
    Date.parse(departureAt) - LIVE_CHECK_LEAD_MINUTES * 60000,
  ).toISOString();

export function journeyFacts(journeys: Journey[] | null, now = new Date()) {
  if (!journeys) return "none (the visitor is signed out)";
  const active = journeys.filter((j) => j.active).slice(0, 5);
  if (!active.length) return "none (no journeys are being tracked)";
  return JSON.stringify({
    now: when(now.toISOString()),
    journeys: active.map((j) => {
      const d = current(j, now);
      const notStarted = Boolean(d.pending);
      return {
        id: j.id,
        route: `${j.leg1.from} → ${j.leg2.to}, change at ${j.leg1.to}`,
        date: dateLabel(j.leg1.departureAt),
        train1: `${j.leg1.number} ${j.leg1.name}, scheduled ${time(j.leg1.departureAt)}–${time(j.leg1.arrivalAt)}, expected arrival ${time(j.first.arrivalAt)}${j.first.platform ? `, platform ${j.first.platform}` : ""}`,
        train2: `${j.leg2.number} ${j.leg2.name}, departs ${time(j.second.departureAt)}${j.second.platform ? `, platform ${j.second.platform}` : ""}`,
        // A trip that has not begun has no live data by design; it is not stale.
        status: notStarted ? "Not started yet" : statusLabel[d.status],
        notStarted,
        ...(notStarted
          ? {
              firstTrainLeaves: when(j.leg1.departureAt),
              liveChecksBegin: when(checksStart(j.leg1.departureAt)),
            }
          : {}),
        spareTime: notStarted
          ? "not checked yet"
          : d.marginMinutes === null
            ? "unknown"
            : d.marginMinutes >= 0
              ? `${d.marginMinutes} minutes spare`
              : `${-d.marginMinutes} minutes short`,
        transferNeeded: d.transferMax,
        dataIsStale: notStarted ? false : d.stale,
        reason: d.reason,
        planB: j.alternatives
          .filter((a) => a.verified)
          .slice(0, 3)
          .map(
            (a) =>
              `${a.number} at ${time(a.departureAt)}${a.platform ? `, platform ${a.platform}` : ""}`,
          ),
        alertsOn: j.alertsEnabled,
        lastLiveUpdate: j.first.updatedAt
          ? when(j.first.updatedAt)
          : "none yet",
      };
    }),
  }).slice(0, 6000);
}

/** The offline answer to "how is my journey doing?". */
export function statusReply(journeys: Journey[] | null, now = new Date()) {
  const j = journeys?.find((x) => x.active);
  if (!j) return "You are not tracking a journey right now.";
  const d = current(j, now);
  if (d.pending)
    return `${j.leg1.from} → ${j.leg2.to}: not started yet. Your first train leaves on ${dateLabel(j.leg1.departureAt)} at ${time(j.leg1.departureAt)}, and live checks begin at ${time(checksStart(j.leg1.departureAt))}.`;
  const head = `${j.leg1.from} → ${j.leg2.to}: ${statusLabel[d.status]}.`;
  const planB = j.alternatives.find((a) => a.verified);
  return `${head} ${d.reason}${planB && ["at-risk", "missed", "cancelled"].includes(d.status) ? ` Next possible: ${planB.number} at ${time(planB.departureAt)}.` : ""}`;
}

/**
 * True when a model reply calls a not-yet-started trip stale or missing data.
 * Every tracked journey must be not started, so a genuine stale warning about a
 * journey that is under way is never overridden.
 */
export function misreadsNotStarted(
  reply: string,
  journeys: Journey[] | null,
  now = new Date(),
) {
  const active = journeys?.filter((j) => j.active) ?? [];
  if (!active.length || !active.every((j) => current(j, now).pending))
    return false;
  return /\b(stale|missing|out of date|outdated|old data)\b|purana|पुराना|गायब/i.test(
    reply,
  );
}
