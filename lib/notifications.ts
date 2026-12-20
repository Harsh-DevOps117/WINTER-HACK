import { randomUUID } from "node:crypto";
import type { Alert, Journey } from "./types";
import { feasibleAlternatives } from "./risk";
const label = {
  safe: "Connection looking good",
  tight: "Your connection is tight",
  "at-risk": "Your connection is at risk",
  uncertain: "Train updates are patchy",
  missed: "Your connection has departed",
  cancelled: "A train is reported cancelled",
};
export function makeAlert(
  j: Journey,
  simulated: boolean,
  now = new Date(),
): Alert {
  const next = feasibleAlternatives(
    j.alternatives,
    j.first,
    j.decision,
    now,
  )[0];
  const nextText = next
    ? ` Next possible service: ${next.number} ${next.name}, ${new Date(next.departureAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST. Check ticket eligibility and station information before boarding.`
    : " No verified alternative is currently available. Check station information.";
  return {
    id: randomUUID(),
    journeyId: j.id,
    ownerId: j.ownerId,
    at: now.toISOString(),
    status: j.decision.status,
    title: label[j.decision.status],
    message: `${j.leg1.to}: ${j.decision.reason}${nextText}`,
    simulated,
    delivery: simulated ? "simulated" : "pending",
    expiresAt: Math.floor(now.getTime() / 1000) + 86400,
  };
}
