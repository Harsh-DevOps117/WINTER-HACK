import { mkdir, readFile, writeFile, rename } from "node:fs/promises";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import {
  GetCommand,
  PutCommand,
  QueryCommand,
  TransactWriteCommand,
} from "@aws-sdk/lib-dynamodb";
import { db, table, journeyKey, shard } from "./aws";
import { demoJourney, emptySnapshot } from "./demo";
import { defaultPreferences } from "./types";
import type { Alert, Journey, Preferences, Snapshot } from "./types";
const demo = () => process.env.DATA_MODE !== "aws";
const directory = process.env.DEMO_DATA_DIR || join(process.cwd(), ".data");
let queue: Promise<unknown> = Promise.resolve();
export const inSequence = <T>(fn: () => Promise<T>): Promise<T> => {
  const result = queue.then(fn);
  queue = result.catch(() => undefined);
  return result;
};
async function local(ownerId: string): Promise<Snapshot> {
  try {
    return JSON.parse(
      await readFile(join(directory, `${ownerId}.json`), "utf8"),
    );
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e;
    const state = { ...emptySnapshot(), journeys: [demoJourney(ownerId)] };
    await save(ownerId, state);
    return state;
  }
}
async function save(ownerId: string, state: Snapshot) {
  await mkdir(directory, { recursive: true });
  const path = join(directory, `${ownerId}.json`);
  const temp = `${path}.${randomUUID()}.tmp`;
  await writeFile(temp, JSON.stringify(state), { mode: 0o600 });
  await rename(temp, path);
}
export async function snapshot(ownerId: string): Promise<Snapshot> {
  if (demo())
    return inSequence(async () => {
      const data = await local(ownerId);
      return {
        ...data,
        alerts: data.alerts.filter((a) => a.expiresAt > Date.now() / 1000),
      };
    });
  let items: Record<string, unknown>[] = [];
  let cursor: Record<string, unknown> | undefined;
  do {
    const result = await db.send(
      new QueryCommand({
        TableName: table(),
        KeyConditionExpression: "pk = :pk",
        ExpressionAttributeValues: { ":pk": `OWNER#${ownerId}` },
        ExclusiveStartKey: cursor,
        ConsistentRead: true,
      }),
    );
    items = items.concat(result.Items || []);
    cursor = result.LastEvaluatedKey;
  } while (cursor);
  return {
    journeys: items
      .filter((i) => String(i.sk).startsWith("JOURNEY#"))
      .map((i) => i.value as Journey),
    alerts: items
      .filter(
        (i) =>
          String(i.sk).startsWith("ALERT#") &&
          Number(i.expiresAt) > Date.now() / 1000,
      )
      .map((i) => i.value as Alert)
      .sort((a, b) => b.at.localeCompare(a.at)),
    preferences:
      (items.find((i) => i.sk === "PREFS")?.value as Preferences) ||
      defaultPreferences,
  };
}
export async function putJourney(journey: Journey, expectedRevision?: number) {
  if (demo())
    return inSequence(async () => {
      const state = await local(journey.ownerId);
      const previous = state.journeys.find((j) => j.id === journey.id);
      if (
        expectedRevision !== undefined &&
        previous?.revision !== expectedRevision
      )
        throw new Error("This journey changed. Refresh and try again.");
      state.journeys = [
        journey,
        ...state.journeys.filter((j) => j.id !== journey.id),
      ];
      await save(journey.ownerId, state);
    });
  await db.send(
    new PutCommand({
      TableName: table(),
      Item: {
        ...journeyKey(journey.ownerId, journey.id),
        adminPk: "JOURNEY",
        adminAt: journey.createdAt,
        value: journey,
        revision: journey.revision,
        expiresAt: journey.expiresAt,
        ...(journey.active
          ? { duePk: shard(journey.id), dueAt: journey.nextCheckAt }
          : {}),
      },
      ConditionExpression:
        expectedRevision === undefined
          ? "attribute_not_exists(pk)"
          : "revision = :revision",
      ...(expectedRevision !== undefined
        ? { ExpressionAttributeValues: { ":revision": expectedRevision } }
        : {}),
    }),
  );
}
export async function addAlert(alert: Alert) {
  if (demo())
    return inSequence(async () => {
      const state = await local(alert.ownerId);
      if (!state.alerts.some((a) => a.id === alert.id))
        state.alerts = [alert, ...state.alerts].slice(0, 100);
      await save(alert.ownerId, state);
    });
  await db.send(
    new PutCommand({
      TableName: table(),
      Item: {
        pk: `OWNER#${alert.ownerId}`,
        sk: `ALERT#${alert.at}#${alert.id}`,
        adminPk: "ALERT",
        adminAt: alert.at,
        value: alert,
        expiresAt: alert.expiresAt,
      },
      ConditionExpression: "attribute_not_exists(pk)",
    }),
  );
}
export async function setPreferences(ownerId: string, value: Preferences) {
  if (demo())
    return inSequence(async () => {
      const state = await local(ownerId);
      state.preferences = value;
      await save(ownerId, state);
    });
  await db.send(
    new PutCommand({
      TableName: table(),
      Item: { pk: `OWNER#${ownerId}`, sk: "PREFS", value },
    }),
  );
}
export async function loadJourney(
  ownerId: string,
  id: string,
): Promise<Journey | undefined> {
  if (demo())
    return (await snapshot(ownerId)).journeys.find((j) => j.id === id);
  const result = await db.send(
    new GetCommand({
      TableName: table(),
      Key: journeyKey(ownerId, id),
      ConsistentRead: true,
    }),
  );
  return result.Item?.value;
}
// Reserve a slot atomically, so concurrent requests cannot bypass the active journey cap.
export async function createJourney(journey: Journey) {
  if (demo())
    return inSequence(async () => {
      const state = await local(journey.ownerId);
      if (state.journeys.filter((j) => j.active).length >= 10)
        throw new Error("You can monitor up to 10 journeys at a time.");
      state.journeys.unshift(journey);
      await save(journey.ownerId, state);
    });
  await db.send(
    new TransactWriteCommand({
      TransactItems: [
        {
          Update: {
            TableName: table(),
            Key: { pk: `OWNER#${journey.ownerId}`, sk: "QUOTA" },
            UpdateExpression:
              "SET #count = if_not_exists(#count, :zero) + :one",
            ConditionExpression:
              "attribute_not_exists(#count) OR #count < :max",
            ExpressionAttributeNames: { "#count": "count" },
            ExpressionAttributeValues: { ":zero": 0, ":one": 1, ":max": 10 },
          },
        },
        {
          Put: {
            TableName: table(),
            Item: {
              ...journeyKey(journey.ownerId, journey.id),
              adminPk: "JOURNEY",
              adminAt: journey.createdAt,
              value: journey,
              revision: journey.revision,
              expiresAt: journey.expiresAt,
              duePk: shard(journey.id),
              dueAt: journey.nextCheckAt,
            },
            ConditionExpression: "attribute_not_exists(pk)",
          },
        },
      ],
    }),
  );
}
export async function stopJourney(j: Journey) {
  if (!j.active) return;
  const stopped = { ...j, active: false, revision: j.revision + 1 };
  if (demo()) return putJourney(stopped, j.revision);
  await db.send(
    new TransactWriteCommand({
      TransactItems: [
        {
          Put: {
            TableName: table(),
            Item: {
              ...journeyKey(j.ownerId, j.id),
              adminPk: "JOURNEY",
              adminAt: stopped.createdAt,
              value: stopped,
              revision: stopped.revision,
              expiresAt: stopped.expiresAt,
            },
            ConditionExpression: "revision = :revision",
            ExpressionAttributeValues: { ":revision": j.revision },
          },
        },
        {
          Update: {
            TableName: table(),
            Key: { pk: `OWNER#${j.ownerId}`, sk: "QUOTA" },
            UpdateExpression: "SET #count = #count - :one",
            ConditionExpression: "#count >= :one",
            ExpressionAttributeNames: { "#count": "count" },
            ExpressionAttributeValues: { ":one": 1 },
          },
        },
      ],
    }),
  );
}
