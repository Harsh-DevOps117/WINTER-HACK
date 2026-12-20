export const time = (date: string) =>
  new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(date));
export const dateLabel = (date: string) =>
  new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
  }).format(new Date(date));
export const fullDate = (date: string) =>
  new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(date));
export const statusLabel = {
  safe: "Looking good",
  tight: "Tight connection",
  "at-risk": "Connection at risk",
  uncertain: "Waiting for updates",
  missed: "Connection departed",
  cancelled: "Train cancelled",
};
export function ago(date: string | null, now = new Date()) {
  if (!date) return "No live update yet";
  const n = Math.max(0, Math.floor((now.getTime() - Date.parse(date)) / 60000));
  return n < 1 ? "Updated just now" : `Updated ${n} min ago`;
}
