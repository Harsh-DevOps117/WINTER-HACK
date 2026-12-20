import type { Alternative, Decision, Journey, Observation } from "./types";
export const minutes = (later: string, earlier: string) =>
  (Date.parse(later) - Date.parse(earlier)) / 60000;
export function evaluate(
  journey: Pick<
    Journey,
    "first" | "second" | "transferMinutes" | "extraBuffer"
  > &
    Partial<Pick<Journey, "leg2">>,
  now = new Date(),
): Decision {
  const { first, second, transferMinutes, extraBuffer } = journey;
  const age = (o: Observation) =>
    o.updatedAt ? minutes(now.toISOString(), o.updatedAt) : Infinity;
  const fresh = (o: Observation) =>
    Number.isFinite(age(o)) && age(o) <= 8 && age(o) >= -2;
  // A connecting train that has not reported at all yet (for example, one that starts at the
  // interchange) is judged on its timetable departure. Trains do not leave before schedule, so this
  // is a conservative bound. A live report that has gone stale is never replaced by the timetable.
  const scheduleBased =
    !fresh(second) &&
    second.updatedAt === null &&
    !second.departed &&
    !second.cancelled;
  const stale = !fresh(first) || !(fresh(second) || scheduleBased);
  const pending =
    first.updatedAt === null && Date.parse(first.departureAt) > now.getTime();
  const departureAt = scheduleBased
    ? (journey.leg2?.departureAt ?? second.departureAt)
    : second.departureAt;
  const timetableNote = scheduleBased
    ? " Your connecting train has no live update yet, so we used its timetable departure."
    : "";
  const unknownPlatforms = !first.platform || !second.platform;
  const transferMin = transferMinutes + extraBuffer;
  const transferMax =
    transferMin +
    (unknownPlatforms ? 8 : first.platform !== second.platform ? 5 : 0);
  const gap = minutes(departureAt, first.arrivalAt);
  const rawMargin = gap - transferMax;
  const validTimes = Number.isFinite(rawMargin);
  let status: Decision["status"];
  let reason: string;
  let margin: number | null = validTimes ? Math.floor(rawMargin) : null;
  if (second.cancelled) {
    status = "cancelled";
    reason =
      "Your connecting train is reported cancelled. Check an alternative before travelling.";
  } else if (first.cancelled) {
    status = "cancelled";
    reason =
      "Your first train is reported cancelled. This journey needs a new first leg.";
  } else if (second.departed && !stale) {
    // A departure alone does not mean the traveller missed it: compare it with the first arrival.
    const madeIt =
      validTimes &&
      Date.parse(first.arrivalAt) <= now.getTime() &&
      gap >= transferMinutes;
    if (madeIt) {
      status = "safe";
      margin = Math.floor(gap - transferMinutes);
      reason = `Your connecting train has left ${journey.leg2?.from ?? "the interchange"}. Reported times left about ${Math.floor(gap)} minutes for your change, so you should be on board.`;
    } else {
      status = "missed";
      reason =
        "Your connecting train has departed before your first train's reported arrival allowed time to change. Check the next feasible service.";
    }
  } else if (!stale && validTimes && Date.parse(departureAt) < now.getTime()) {
    status = "uncertain";
    reason =
      "The last expected departure time has passed without a confirmed departure update. Check station information.";
  } else if (stale || !validTimes) {
    status = "uncertain";
    reason = pending
      ? "Your first train has not started yet. Live checks begin 10 minutes before departure."
      : "Train updates are missing or over 8 minutes old. We cannot reliably assess this connection.";
  } else if (rawMargin < 0) {
    status = "at-risk";
    reason = `Your transfer needs up to ${transferMax} minutes. The current arrival leaves ${Math.max(0, Math.floor(gap))} minutes.${timetableNote}`;
  } else if (rawMargin < 10) {
    status = "tight";
    reason = `You have about ${Math.floor(rawMargin)} minutes to spare after the transfer buffer. Keep an eye on updates.${timetableNote}`;
  } else {
    status = "safe";
    reason = `You have about ${Math.floor(rawMargin)} minutes to spare after allowing for your transfer.${timetableNote}`;
  }
  return {
    status,
    marginMinutes: status === "uncertain" || stale ? null : margin,
    transferMin,
    transferMax,
    stale,
    scheduleBased,
    pending: stale && pending,
    reason,
    signature: JSON.stringify([first, second]),
    evaluatedAt: now.toISOString(),
  };
}
export function shouldAlert(
  journey: Journey,
  decision: Decision,
  now = new Date(),
): boolean {
  if (!journey.active || !journey.alertsEnabled) return false;
  const sinceLast = journey.lastAlertAt
    ? minutes(now.toISOString(), journey.lastAlertAt)
    : Infinity;
  if (journey.lastAlertStatus === decision.status && sinceLast < 15)
    return false;
  if (decision.status === "cancelled" || decision.status === "missed")
    return true;
  // One all-clear after a warning, so nobody acts on an outdated alert. A connection hovering at
  // the edge of "tight" does not count as recovered, to avoid alternating warnings.
  if (decision.status === "safe" || decision.status === "tight") {
    const recovered =
      decision.status === "safe" || (decision.marginMinutes ?? 0) >= 5;
    return (
      recovered &&
      (journey.lastAlertStatus === "at-risk" ||
        journey.lastAlertStatus === "uncertain")
    );
  }
  const untilDeparture = minutes(journey.second.departureAt, now.toISOString());
  if (decision.status === "uncertain")
    // Not before the trip starts, and not straight after another warning.
    return (
      !decision.pending &&
      sinceLast >= 15 &&
      untilDeparture >= -30 &&
      untilDeparture <= 30
    );
  // Only a distinct upstream observation can confirm risk; polling the same data cannot.
  const distinct = journey.lastSignature !== decision.signature;
  const readings = distinct ? journey.riskReadings + 1 : journey.riskReadings;
  return (
    decision.status === "at-risk" && (readings >= 2 || untilDeparture <= 10)
  );
}
export function feasibleAlternatives(
  alternatives: Alternative[],
  first: Observation,
  decision: Decision,
  now = new Date(),
) {
  if (first.cancelled || decision.stale) return [];
  const readyAt = Math.max(
    Date.parse(first.arrivalAt) + decision.transferMax * 60000,
    now.getTime(),
  );
  return alternatives
    .filter((a) => a.verified && Date.parse(a.departureAt) >= readyAt)
    .sort((a, b) => Date.parse(a.departureAt) - Date.parse(b.departureAt));
}
export function advance(
  journey: Journey,
  now = new Date(),
): { journey: Journey; notify: boolean } {
  const decision = evaluate(journey, now);
  const notify = shouldAlert(journey, decision, now);
  const danger = decision.status === "at-risk";
  const riskReadings = danger
    ? journey.lastSignature !== decision.signature
      ? journey.riskReadings + 1
      : journey.riskReadings
    : 0;
  return {
    journey: {
      ...journey,
      decision,
      riskReadings,
      lastSignature: decision.signature,
      revision: journey.revision + 1,
      nextCheckAt: now.getTime() + 60000,
      ...(notify
        ? { lastAlertAt: now.toISOString(), lastAlertStatus: decision.status }
        : {}),
    },
    notify,
  };
}
