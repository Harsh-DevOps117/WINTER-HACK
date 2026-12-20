import {
  QueryCommand,
  TransactWriteCommand,
  UpdateCommand,
} from "@aws-sdk/lib-dynamodb";
import { randomUUID } from "node:crypto";
import { getOperatorSettings, getTraveller } from "../lib/accounts";
import { db, journeyKey, shard, table } from "../lib/aws";
import { makeAlert } from "../lib/notifications";
import { railkitEnabled, monitorIntervalMs } from "../lib/provider-config";
import { ProviderError } from "../lib/railkit-sdk";
import { refreshLive } from "../lib/provider";
import { advance } from "../lib/risk";
import { stopJourney } from "../lib/store";
import type { Journey } from "../lib/types";
export async function handler() {
  if ((await getOperatorSettings()).monitoringPaused)
    return { checked: 0, paused: true };
  if (!railkitEnabled())
    throw new Error(
      "Worker requires a live provider; simulated observations cannot send external alerts.",
    );
  const now = Date.now();
  const deadline = now + 100000;
  let checked = 0;
  let failed = 0;
  for (let offset = 0; offset < 4; offset++) {
    const n = (Math.floor(now / monitorIntervalMs()) + offset) % 4;
    let cursor: Record<string, unknown> | undefined;
    do {
      const page = await db.send(
        new QueryCommand({
          TableName: table(),
          IndexName: "due",
          KeyConditionExpression: "duePk = :shard AND dueAt <= :now",
          ExpressionAttributeValues: { ":shard": `DUE#${n}`, ":now": now },
          ExclusiveStartKey: cursor,
          Limit: 5,
        }),
      );
      for (const item of page.Items || []) {
        if (Date.now() > deadline) {
          if (failed)
            throw new Error(`${failed} journey checks require retry.`);
          return { checked, deferred: true };
        }
        const j = item.value as Journey;
        const key = journeyKey(j.ownerId, j.id);
        const lease = randomUUID();
        try {
          await db.send(
            new UpdateCommand({
              TableName: table(),
              Key: key,
              UpdateExpression: "SET dueAt = :next, leaseId = :lease",
              ConditionExpression: "dueAt = :due AND revision = :revision",
              ExpressionAttributeValues: {
                ":next": Date.now() + 180000,
                ":due": item.dueAt,
                ":revision": j.revision,
                ":lease": lease,
              },
            }),
          );
        } catch (e) {
          if ((e as Error).name === "ConditionalCheckFailedException") continue;
          throw e;
        }
        try {
          if (
            !j.active ||
            j.expiresAt * 1000 < now ||
            Date.parse(j.leg2.arrivalAt) + 7200000 < now
          ) {
            await stopJourney(j);
            continue;
          }
          const traveller = await getTraveller(j.ownerId);
          if (!traveller || traveller.status !== "active") {
            await stopJourney(j);
            continue;
          }
          const observed = await refreshLive(j);
          const result = advance(observed, new Date());
          const updated = {
            ...result.journey,
            nextCheckAt: Date.now() + monitorIntervalMs(),
          };
          const alert = result.notify ? makeAlert(updated, false) : null;
          await db.send(
            new TransactWriteCommand({
              TransactItems: [
                {
                  Put: {
                    TableName: table(),
                    Item: {
                      ...key,
                      adminPk: "JOURNEY",
                      adminAt: updated.createdAt,
                      value: updated,
                      revision: updated.revision,
                      expiresAt: updated.expiresAt,
                      duePk: shard(updated.id),
                      dueAt: updated.nextCheckAt,
                    },
                    ConditionExpression:
                      "revision = :revision AND leaseId = :lease",
                    ExpressionAttributeValues: {
                      ":revision": j.revision,
                      ":lease": lease,
                    },
                  },
                },
                ...(alert
                  ? [
                      {
                        Put: {
                          TableName: table(),
                          Item: {
                            pk: `OWNER#${j.ownerId}`,
                            sk: `ALERT#${alert.at}#${alert.id}`,
                            kind: "alert",
                            adminPk: "ALERT",
                            adminAt: alert.at,
                            value: alert,
                            expiresAt: alert.expiresAt,
                          },
                          ConditionExpression: "attribute_not_exists(pk)",
                        },
                      },
                    ]
                  : []),
              ],
            }),
          );
          checked++;
        } catch (e) {
          const providerLimited =
            e instanceof ProviderError &&
            ["quota", "busy", "timeout"].includes(e.code);
          if (!providerLimited) failed++;
          console.error("Journey check failed", {
            journeyId: j.id,
            error: (e as Error).name,
          });
          // A failed refresh remains retryable after one minute, without changing last-known data.
          try {
            await db.send(
              new UpdateCommand({
                TableName: table(),
                Key: key,
                UpdateExpression: "SET dueAt = :next REMOVE leaseId",
                ConditionExpression: "leaseId = :lease",
                ExpressionAttributeValues: {
                  ":next": Date.now() + monitorIntervalMs(),
                  ":lease": lease,
                },
              }),
            );
          } catch (error) {
            if ((error as Error).name !== "ConditionalCheckFailedException")
              throw error;
          }
        }
      }
      cursor = page.LastEvaluatedKey;
    } while (cursor);
  }
  console.info("Monitoring complete", { checked, failed });
  if (failed) throw new Error(`${failed} journey checks require retry.`);
  return { checked };
}
