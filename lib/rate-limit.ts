import { UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { db, table } from "./aws";
import { isDemo } from "./accounts";

const memory = new Map<string, { count: number; until: number }>();

/**
 * Counts one use of `name` for `subject` in the current window. Returns false
 * once `limit` uses have been made. DynamoDB in live mode, memory in demo mode.
 */
export async function allow(
  subject: string,
  name: string,
  limit: number,
  windowSeconds: number,
): Promise<boolean> {
  const bucket = Math.floor(Date.now() / (windowSeconds * 1000));
  const key = `${subject}|${name}#${bucket}`;
  if (isDemo()) {
    const now = Date.now();
    for (const [k, v] of memory) if (v.until < now) memory.delete(k);
    const entry = memory.get(key) ?? {
      count: 0,
      until: now + windowSeconds * 1000,
    };
    if (entry.count >= limit) return false;
    entry.count++;
    memory.set(key, entry);
    return true;
  }
  try {
    await db.send(
      new UpdateCommand({
        TableName: table(),
        Key: { pk: `RATE#${subject}`, sk: `${name}#${bucket}` },
        UpdateExpression:
          "SET #count = if_not_exists(#count,:zero) + :one, expiresAt = :ttl",
        ConditionExpression: "attribute_not_exists(#count) OR #count < :limit",
        ExpressionAttributeNames: { "#count": "count" },
        ExpressionAttributeValues: {
          ":zero": 0,
          ":one": 1,
          ":limit": limit,
          ":ttl": Math.floor(Date.now() / 1000) + windowSeconds * 2,
        },
      }),
    );
    return true;
  } catch (e) {
    if ((e as Error).name === "ConditionalCheckFailedException") return false;
    throw e;
  }
}
