import { randomUUID } from "node:crypto";
import {
  GetCommand,
  PutCommand,
  UpdateCommand,
  TransactWriteCommand,
} from "@aws-sdk/lib-dynamodb";
import { db, table } from "./aws";
import { ProviderError } from "./railkit-sdk";

export type ProviderCacheEntry = { data: unknown; freshUntil: number };
export type ProviderCacheStore = {
  read(key: string): Promise<ProviderCacheEntry | undefined>;
  claim(key: string, lease: string, until: number): Promise<boolean>;
  write(key: string, lease: string, value: ProviderCacheEntry): Promise<void>;
  release(key: string, lease: string): Promise<void>;
};
const cacheKey = (key: string) => ({
  pk: "PROVIDER#RAILKIT",
  sk: `CACHE#${key}`,
});
const conditional = (error: unknown) =>
  (error as Error).name === "ConditionalCheckFailedException";
export const awsProviderCache: ProviderCacheStore = {
  async read(key) {
    const response = await db.send(
      new GetCommand({
        TableName: table(),
        Key: cacheKey(key),
        ConsistentRead: true,
      }),
    );
    return response.Item?.cached;
  },
  async claim(key, lease, until) {
    try {
      await db.send(
        new UpdateCommand({
          TableName: table(),
          Key: cacheKey(key),
          UpdateExpression:
            "SET leaseId = :lease, leaseUntil = :until, expiresAt = :ttl",
          ConditionExpression:
            "attribute_not_exists(leaseUntil) OR leaseUntil < :now",
          ExpressionAttributeValues: {
            ":lease": lease,
            ":until": until,
            ":now": Date.now(),
            ":ttl": Math.floor(until / 1000) + 3600,
          },
        }),
      );
      return true;
    } catch (error) {
      if (conditional(error)) return false;
      throw error;
    }
  },
  async write(key, lease, cached) {
    try {
      await db.send(
        new PutCommand({
          TableName: table(),
          Item: {
            ...cacheKey(key),
            cached,
            expiresAt: Math.ceil(cached.freshUntil / 1000),
          },
          ConditionExpression: "leaseId = :lease",
          ExpressionAttributeValues: { ":lease": lease },
        }),
      );
    } catch (error) {
      if (!conditional(error)) throw error;
    }
  },
  async release(key, lease) {
    try {
      await db.send(
        new UpdateCommand({
          TableName: table(),
          Key: cacheKey(key),
          UpdateExpression: "REMOVE leaseId, leaseUntil",
          ConditionExpression: "leaseId = :lease",
          ExpressionAttributeValues: { ":lease": lease },
        }),
      );
    } catch (error) {
      if (!conditional(error)) throw error;
    }
  },
};
export function providerBudgetLimit() {
  const value = Number(process.env.RAILKIT_REQUEST_BUDGET || "5000");
  if (!Number.isInteger(value) || value < 1 || value > 100000)
    throw new ProviderError("configuration");
  return value;
}
export function providerBudgetCycle() {
  const value = process.env.RAILKIT_BUDGET_CYCLE || "initial";
  if (!/^[a-zA-Z0-9_-]{1,64}$/.test(value))
    throw new ProviderError("configuration");
  return value;
}
const budgetKey = () => ({
  pk: "PROVIDER#RAILKIT",
  sk: `BUDGET#${providerBudgetCycle()}`,
});
export async function takeProviderBudget() {
  const bucket = Math.floor(Date.now() / 600000);
  try {
    await db.send(
      new TransactWriteCommand({
        TransactItems: [
          {
            Update: {
              TableName: table(),
              Key: budgetKey(),
              UpdateExpression: "SET used = if_not_exists(used, :zero) + :one",
              ConditionExpression:
                "attribute_not_exists(used) OR used < :limit",
              ExpressionAttributeValues: {
                ":zero": 0,
                ":one": 1,
                ":limit": providerBudgetLimit(),
              },
            },
          },
          {
            Update: {
              TableName: table(),
              Key: { pk: "PROVIDER#RAILKIT", sk: `RATE#${bucket}` },
              UpdateExpression:
                "SET used = if_not_exists(used, :zero) + :one, expiresAt = :ttl",
              ConditionExpression:
                "attribute_not_exists(used) OR used < :limit",
              ExpressionAttributeValues: {
                ":zero": 0,
                ":one": 1,
                ":limit": 100,
                ":ttl": Math.floor(Date.now() / 1000) + 1200,
              },
            },
          },
        ],
      }),
    );
  } catch (error) {
    const failure = error as {
      name?: string;
      CancellationReasons?: { Code?: string }[];
    };
    if (failure.name === "TransactionCanceledException") {
      if (failure.CancellationReasons?.[0]?.Code === "ConditionalCheckFailed")
        throw new ProviderError("quota");
      if (failure.CancellationReasons?.[1]?.Code === "ConditionalCheckFailed")
        throw new ProviderError("busy");
    }
    throw error;
  }
}
export async function getProviderBudget() {
  const result = await db.send(
    new GetCommand({
      TableName: table(),
      Key: budgetKey(),
      ConsistentRead: true,
    }),
  );
  return {
    used: Number(result.Item?.used || 0),
    limit: providerBudgetLimit(),
    cycle: providerBudgetCycle(),
  };
}
export function createProviderRequester(
  store: ProviderCacheStore,
  reserve: () => Promise<void>,
  now = Date.now,
) {
  const pending = new Map<string, Promise<unknown>>();
  return async function request<T>(
    key: string,
    ttlMs: number,
    load: () => Promise<unknown>,
    validate: (data: unknown) => T,
  ): Promise<T> {
    const work = async () => {
      const cached = await store.read(key);
      if (cached && cached.freshUntil > now()) return validate(cached.data);
      const lease = randomUUID();
      if (!(await store.claim(key, lease, now() + 45000)))
        throw new ProviderError("busy");
      try {
        // Another process may have filled the cache just before we claimed its released lease.
        const filled = await store.read(key);
        if (filled && filled.freshUntil > now()) {
          await store.release(key, lease);
          return validate(filled.data);
        }
        await reserve();
        const data = validate(await load());
        await store.write(key, lease, { data, freshUntil: now() + ttlMs });
        return data;
      } catch (error) {
        // A timed-out SDK request may still be finishing; retain its short lease to prevent a retry storm.
        if (!(error instanceof ProviderError && error.code === "timeout"))
          await store.release(key, lease);
        throw error;
      }
    };
    let result = pending.get(key);
    if (!result) {
      result = work().finally(() => pending.delete(key));
      pending.set(key, result);
    }
    return result as Promise<T>;
  };
}
