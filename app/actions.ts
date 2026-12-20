"use server";
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { owner } from "@/lib/auth";
import {
  createJourney,
  loadJourney,
  putJourney,
  setPreferences,
  addAlert,
} from "@/lib/store";
import { journeySchema, preferencesSchema } from "@/lib/validation";
import { advance, evaluate } from "@/lib/risk";
import { makeAlert } from "@/lib/notifications";
import type { Journey } from "@/lib/types";
const update = () => {
  revalidatePath("/", "layout");
};
const failure = (e: unknown) => ({
  error:
    e instanceof Error && e.name === "ZodError"
      ? "Please check the journey details and dates."
      : e instanceof Error && e.message.includes("Refresh")
        ? e.message
        : "Could not save this change. Check your configuration and try again.",
});
export async function addJourney(
  input: unknown,
): Promise<{ error?: string; success?: boolean }> {
  const ownerId = await owner();
  const parsed = journeySchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  try {
    const now = new Date();
    const data = parsed.data;
    const base = {
      ...data,
      id: randomUUID(),
      ownerId,
      active: true,
      createdAt: now.toISOString(),
      first: {
        updatedAt: null,
        arrivalAt: data.leg1.arrivalAt,
        departureAt: data.leg1.departureAt,
        cancelled: false,
      },
      second: {
        updatedAt: null,
        arrivalAt: data.leg2.arrivalAt,
        departureAt: data.leg2.departureAt,
        cancelled: false,
      },
      alternatives: [],
      riskReadings: 0,
      revision: 0,
      nextCheckAt: Math.max(
        Date.now(),
        Date.parse(data.leg1.departureAt) - 600000,
      ),
      expiresAt: Math.floor(Date.parse(data.leg2.arrivalAt) / 1000) + 86400,
    };
    const journey: Journey = { ...base, decision: evaluate(base) };
    await createJourney(journey);
    update();
    return { success: true };
  } catch (e) {
    console.error(
      "Journey creation failed",
      e instanceof Error ? e.name : "unknown",
    );
    return failure(e);
  }
}
export async function changeJourney(id: string, action: "toggle" | "stop") {
  const ownerId = await owner();
  try {
    const j = await loadJourney(ownerId, id);
    if (!j) return { error: "Journey not found." };
    if (action === "stop") {
      const { stopJourney } = await import("@/lib/store");
      await stopJourney(j);
    } else
      await putJourney(
        { ...j, alertsEnabled: !j.alertsEnabled, revision: j.revision + 1 },
        j.revision,
      );
    update();
    return { success: true };
  } catch (e) {
    return failure(e);
  }
}
export async function refreshJourney(id: string) {
  const ownerId = await owner();
  try {
    const j = await loadJourney(ownerId, id);
    if (!j || !j.active)
      return { error: "This journey is no longer being monitored." };
    if (process.env.DATA_MODE === "aws")
      return {
        error:
          "Live journeys refresh automatically at the configured monitoring interval. Use Refresh overview to load the latest saved check.",
      };
    // The simulation advances timestamps intentionally and never sends an SNS message.
    const now = new Date();
    const first = { ...j.first, updatedAt: now.toISOString() };
    const second = { ...j.second, updatedAt: now.toISOString() };
    const result = advance({ ...j, first, second }, now);
    await putJourney(result.journey, j.revision);
    if (result.notify) await addAlert(makeAlert(result.journey, true, now));
    update();
    return { success: true };
  } catch (e) {
    return failure(e);
  }
}
export async function simulate(
  id: string,
  scenario: "delay" | "stale" | "recover",
) {
  const ownerId = await owner();
  if (process.env.DATA_MODE === "aws")
    return { error: "Simulation is only available in demo mode." };
  try {
    const j = await loadJourney(ownerId, id);
    if (!j || !j.active) return { error: "Journey not found." };
    const now = new Date();
    const stamp = (offset: number) =>
      new Date(now.getTime() + offset * 60000).toISOString();
    const updatedAt = scenario === "stale" ? stamp(-15) : stamp(0);
    const first = {
      ...j.first,
      updatedAt,
      arrivalAt: stamp(scenario === "recover" ? 5 : 35),
    };
    const second = { ...j.second, updatedAt, departureAt: stamp(40) };
    const result = advance(
      {
        ...j,
        first,
        second,
        lastAlertStatus: undefined,
        riskReadings: scenario === "delay" ? 1 : j.riskReadings,
      },
      now,
    );
    await putJourney(result.journey, j.revision);
    if (result.notify) await addAlert(makeAlert(result.journey, true, now));
    update();
    return { success: true };
  } catch (e) {
    return failure(e);
  }
}
export async function savePreferences(
  input: unknown,
): Promise<{ error?: string; success?: boolean }> {
  const ownerId = await owner();
  const parsed = preferencesSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  try {
    await setPreferences(ownerId, parsed.data);
    update();
    return { success: true };
  } catch (e) {
    return failure(e);
  }
}
