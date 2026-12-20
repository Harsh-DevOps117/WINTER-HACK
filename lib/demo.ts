import { randomUUID } from "node:crypto";
import { evaluate } from "./risk";
import type { Journey, Snapshot } from "./types";
import { defaultPreferences } from "./types";
export function demoJourney(ownerId: string, now = new Date()): Journey {
  const at = (mins: number) =>
    new Date(now.getTime() + mins * 60000).toISOString();
  const base = {
    id: randomUUID(),
    ownerId,
    leg1: {
      number: "12124",
      name: "Deccan Queen",
      from: "Pune",
      fromCode: "PUNE",
      to: "Kalyan",
      toCode: "KYN",
      departureAt: at(-100),
      arrivalAt: at(26),
      platform: "4",
    },
    leg2: {
      number: "12109",
      name: "Panchavati Express",
      from: "Kalyan",
      fromCode: "KYN",
      to: "Nashik Road",
      toCode: "NK",
      departureAt: at(59),
      arrivalAt: at(185),
      platform: "6",
    },
    transferMinutes: 10,
    extraBuffer: 3,
    alertsEnabled: true,
    active: true,
    createdAt: at(-120),
    first: {
      updatedAt: at(-1),
      arrivalAt: at(50),
      departureAt: at(-100),
      platform: "4",
      cancelled: false,
    },
    second: {
      updatedAt: at(-1),
      arrivalAt: at(185),
      departureAt: at(59),
      platform: "6",
      cancelled: false,
    },
    alternatives: [
      {
        number: "11025",
        name: "Next available service",
        departureAt: at(90),
        arrivalAt: at(240),
        platform: "5",
        verified: true,
      },
      {
        number: "12137",
        name: "Later evening service",
        departureAt: at(125),
        arrivalAt: at(280),
        platform: "7",
        verified: true,
      },
    ],
    riskReadings: 2,
    revision: 0,
    nextCheckAt: now.getTime() + 60000,
    expiresAt: Math.floor(now.getTime() / 1000) + 86400,
  };
  return { ...base, decision: evaluate(base, now) };
}
export function emptySnapshot(): Snapshot {
  return { journeys: [], alerts: [], preferences: { ...defaultPreferences } };
}
