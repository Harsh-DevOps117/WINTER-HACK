"use server";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import {
  setMonitoringPaused,
  getTraveller,
  setTravellerSuspended,
  auditAction,
} from "@/lib/accounts";
import { loadJourney, stopJourney } from "@/lib/store";
export async function adminAction(
  operation: "pause" | "resume" | "suspend" | "restore" | "stop",
  targetId?: string,
  journeyId?: string,
): Promise<{ error?: string; success?: boolean }> {
  const actor = await requireAdmin();
  try {
    const uuid =
      /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
    if (targetId && !uuid.test(targetId))
      return { error: "Invalid traveller identifier." };
    if (journeyId && !uuid.test(journeyId))
      return { error: "Invalid journey identifier." };
    if (operation === "pause" || operation === "resume")
      await setMonitoringPaused(actor.id, operation === "pause");
    else if (operation === "suspend" || operation === "restore") {
      const target = targetId ? await getTraveller(targetId) : undefined;
      if (!target) return { error: "Traveller not found." };
      await setTravellerSuspended(actor.id, target, operation === "suspend");
    } else if (operation === "stop") {
      if (!targetId || !journeyId) return { error: "Journey not found." };
      const j = await loadJourney(targetId, journeyId);
      if (!j) return { error: "Journey not found." };
      await stopJourney(j);
      await auditAction(
        actor.id,
        "journey.stopped",
        `${targetId}/${journeyId}`,
      );
    } else return { error: "Unknown operator action." };
    revalidatePath("/", "layout");
    return { success: true };
  } catch (e) {
    return {
      error: (e as Error).message.includes("own administrator")
        ? (e as Error).message
        : "The record changed or the update failed. Refresh and try again.",
    };
  }
}
