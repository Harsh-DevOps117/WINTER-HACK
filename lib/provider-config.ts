export function railkitEnabled() {
  return ["railkit", "railkit-sdk"].includes(process.env.TRAIN_PROVIDER || "");
}
export function monitorIntervalMs() {
  const seconds = Number(process.env.MONITOR_INTERVAL_SECONDS || "300");
  if (!Number.isInteger(seconds) || seconds < 60 || seconds > 1800)
    throw new Error("Invalid monitoring interval.");
  return seconds * 1000;
}
