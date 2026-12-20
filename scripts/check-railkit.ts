import {
  getTrainSchedule,
  getLiveTrain,
  apiDate,
  istDate,
} from "../lib/provider";
import { getProviderBudget } from "../lib/railkit-cache";
import { findConnections } from "../lib/search";
import { ProviderError } from "../lib/railkit-sdk";
async function main() {
  const number = process.argv[2] || "12124";
  const before = await getProviderBudget();
  const schedule = await getTrainSchedule(number);
  const second = await getTrainSchedule(number);
  if (process.argv.includes("--live")) {
    const running = await getLiveTrain(
      "12137",
      apiDate(new Date().toISOString()),
    );
    console.log(
      JSON.stringify({
        liveRecord: true,
        train: "12137",
        stops: running.timeline.length,
        reportedAt: running.lastUpdate || null,
      }),
    );
  }
  if (process.argv.includes("--search")) {
    const date = istDate(new Date(Date.now() + 86400000).toISOString());
    const results = await findConnections("provider-readiness-check", {
      from: "PUNE",
      via: "KYN",
      to: "NK",
      date,
    });
    console.log(
      JSON.stringify({
        liveSearch: true,
        date,
        connections: results.length,
        trains: results.map((r) => [r.first.number, r.second.number]),
      }),
    );
  }
  const after = await getProviderBudget();
  if (!schedule.route.length || second.route.length !== schedule.route.length)
    throw new Error("Train route response is incomplete.");
  console.log(
    JSON.stringify({
      connected: true,
      transport: "official RailKit SDK",
      train: number,
      routeStops: schedule.route.length,
      first: schedule.route[0].stnCode,
      last: schedule.route.at(-1)?.stnCode,
      budgetBefore: before.used,
      budgetAfter: after.used,
      requestBudget: after.limit,
      repeatedRead: "cached",
    }),
  );
}
main().catch((error) => {
  console.error(
    error instanceof ProviderError
      ? `${error.name}: ${error.code}: ${error.message}`
      : `Provider check failed: ${error.name}`,
  );
  process.exitCode = 1;
});
