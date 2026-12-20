import type { Alternative, Decision, Journey, Observation } from "./types";
export const minutes = (later: string, earlier: string) =>
  (Date.parse(later) - Date.parse(earlier)) / 60000;
export function evaluate(
  journey: Pick<
    Journey,
    "first" | "second" | "transferMinutes" | "extraBuffer"
  >,
  now = new Date(),
): Decision {
  const { first, second, transferMinutes, extraBuffer } = journey;
  const age = (o: Observation) =>
    o.updatedAt ? minutes(now.toISOString(), o.updatedAt) : Infinity;
  const stale = [first, second].some(
    (o) => !Number.isFinite(age(o)) || age(o) > 8 || age(o) < -2,
  );
  const unknownPlatforms = !first.platform || !second.platform;
  const transferMin = transferMinutes + extraBuffer;
  const transferMax =
    transferMin +
    (unknownPlatforms ? 8 : first.platform !== second.platform ? 5 : 0);
  const rawMargin = minutes(second.departureAt, first.arrivalAt) - transferMax;
  const validTimes = Number.isFinite(rawMargin);
  let status: Decision["status"];
  let reason: string;
  if (second.cancelled) {
    status = "cancelled";
    reason =
      "Your connecting train is reported cancelled. Check an alternative before travelling.";
  } else if (first.cancelled) {
    status = "cancelled";
    reason =
      "Your first train is reported cancelled. This journey needs a new first leg.";
  } else if (second.departed && !stale) {
    status = "missed";
    reason =
      "Your connecting train has departed the interchange. Check the next feasible service.";
  } else if (
    !stale &&
    validTimes &&
    Date.parse(second.departureAt) < now.getTime()
  ) {
    status = "uncertain";
    reason =
      "The last expected departure time has passed without a confirmed departure update. Check station information.";
  } else if (stale || !validTimes) {
    status = "uncertain";
    reason =
      "Train updates are missing or over 8 minutes old. We cannot reliably assess this connection.";
  } else if (rawMargin < 0) {
    status = "at-risk";
    reason = `Your transfer needs up to ${transferMax} minutes. The current arrival leaves ${Math.max(0, Math.floor(minutes(second.departureAt, first.arrivalAt)))} minutes.`;
  } else if (rawMargin < 10) {
    status = "tight";
    reason = `You have about ${Math.floor(rawMargin)} minutes to spare after the transfer buffer. Keep an eye on updates.`;
  } else {
    status = "safe";
    reason = `You have about ${Math.floor(rawMargin)} minutes to spare after allowing for your transfer.`;
  }
  return {
    status,
    marginMinutes:
      status === "uncertain" || stale || !validTimes
        ? null
        : Math.floor(rawMargin),
    transferMin,
    transferMax,
    stale,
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
  if (!journey.active || !journey.alertsEnabled || decision.status === "safe")
    return false;
  if (
    journey.lastAlertStatus === decision.status &&
    journey.lastAlertAt &&
    minutes(now.toISOString(), journey.lastAlertAt) < 15
  )
    return false;
  if (decision.status === "cancelled" || decision.status === "missed")
    return true;
  const untilDeparture = minutes(journey.second.departureAt, now.toISOString());
  if (decision.status === "uncertain")
    return untilDeparture >= -30 && untilDeparture <= 30;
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
