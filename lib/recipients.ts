import type { Traveller } from "./types";
export function recipientTopic(
  user: Traveller | undefined,
  ownerId: string,
  prefix: string | undefined,
): string | null {
  if (
    !user ||
    user.id !== ownerId ||
    !user.verified ||
    user.status !== "active" ||
    !user.notifications.enabled ||
    user.notifications.state !== "confirmed" ||
    !prefix
  )
    return null;
  if (!/^[a-f0-9-]{36}$/.test(ownerId)) return null;
  const expected = `${prefix}${ownerId}`;
  return user.notifications.topicArn === expected ? expected : null;
}
