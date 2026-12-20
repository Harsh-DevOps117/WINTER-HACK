import { test } from "node:test";
import assert from "node:assert/strict";
import {
  SNSClient,
  PublishCommand,
  GetSubscriptionAttributesCommand,
  ListSubscriptionsByTopicCommand,
} from "@aws-sdk/client-sns";
import { GetCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { marshall } from "@aws-sdk/util-dynamodb";
import { db } from "../lib/aws";
import { handler } from "../worker/notify";
import type { Alert, Traveller } from "../lib/types";
const owner = "11111111-1111-4111-8111-111111111111";
const other = "22222222-2222-4222-8222-222222222222";
const prefix = "arn:aws:sns:ap-south-1:123456789012:fog-mode-dev-user-";
const topic = `${prefix}${owner}`;
const user = (): Traveller => ({
  id: owner,
  name: "Traveller A",
  email: "a@example.com",
  verified: true,
  role: "traveller",
  status: "active",
  createdAt: new Date().toISOString(),
  revision: 0,
  notifications: {
    enabled: true,
    state: "confirmed",
    topicArn: topic,
    subscriptionArn: `${topic}:subscription`,
  },
});
const alert = (): Alert => ({
  id: "test-alert",
  journeyId: "test-journey",
  ownerId: owner,
  title: "Connection at risk",
  message: "Private journey A",
  at: new Date().toISOString(),
  delivery: "pending",
  simulated: false,
  status: "at-risk",
  expiresAt: Math.floor(Date.now() / 1000) + 86400,
});
const event = (a = alert()) => ({
  Records: [
    {
      eventID: "event-1",
      dynamodb: {
        SequenceNumber: "sequence-1",
        NewImage: marshall({
          pk: `OWNER#${owner}`,
          sk: "ALERT#test",
          kind: "alert",
          value: a,
        }),
      },
    },
  ],
});
const attrs = () => ({
  PendingConfirmation: "false",
  Protocol: "email",
  Endpoint: "a@example.com",
  TopicArn: topic,
});
function setup(
  ctx: import("node:test").TestContext,
  options: {
    account?: Traveller;
    record?: Alert;
    subscription?: Record<string, string>;
    publishFails?: boolean;
    inactive?: boolean;
    preferenceOff?: boolean;
  } = {},
) {
  process.env.SNS_USER_TOPIC_PREFIX = prefix;
  process.env.DYNAMODB_TABLE = "test";
  const order: string[] = [];
  const publishes: PublishCommand[] = [];
  const updates: UpdateCommand[] = [];
  ctx.mock.method(db, "send", async (command: unknown) => {
    if (command instanceof GetCommand) {
      const sk = command.input.Key?.sk;
      if (sk === "ACCOUNT")
        return { Item: { value: options.account || user() } };
      if (sk === "PREFS")
        return { Item: { value: { alertsEnabled: !options.preferenceOff } } };
      if (String(sk).startsWith("JOURNEY#"))
        return {
          Item: {
            value: {
              id: "test-journey",
              ownerId: owner,
              active: !options.inactive,
              alertsEnabled: true,
            },
          },
        };
      return { Item: { value: options.record || alert() } };
    }
    assert.ok(command instanceof UpdateCommand);
    updates.push(command);
    order.push(String(command.input.ExpressionAttributeValues?.[":delivery"]));
    return {};
  });
  ctx.mock.method(SNSClient.prototype, "send", async (command: unknown) => {
    if (command instanceof GetSubscriptionAttributesCommand)
      return { Attributes: options.subscription || attrs() };
    if (command instanceof ListSubscriptionsByTopicCommand)
      return {
        Subscriptions: [
          {
            SubscriptionArn: `${topic}:subscription`,
            TopicArn: topic,
            Protocol: options.subscription?.Protocol || "email",
            Endpoint: options.subscription?.Endpoint || "a@example.com",
          },
        ],
      };
    assert.ok(command instanceof PublishCommand);
    publishes.push(command);
    order.push("publish");
    if (options.publishFails) throw new Error("SNS unavailable");
    return {};
  });
  return { order, publishes, updates };
}
test("notification publishes only to the journey owner’s topic before marking sent", async (ctx) => {
  const r = setup(ctx);
  assert.deepEqual(await handler(event()), { batchItemFailures: [] });
  assert.deepEqual(r.order, ["publish", "sent"]);
  assert.equal(r.publishes[0].input.TopicArn, topic);
  assert.equal(
    r.publishes[0].input.MessageAttributes?.ownerId.StringValue,
    owner,
  );
});
test("a failed SNS publication remains retryable without a sent flag", async (ctx) => {
  const r = setup(ctx, { publishFails: true });
  assert.deepEqual((await handler(event())).batchItemFailures, [
    { itemIdentifier: "sequence-1" },
  ]);
  assert.equal(r.updates.length, 0);
});
test("stream replay skips previously sent records", async (ctx) => {
  const r = setup(ctx, { record: { ...alert(), delivery: "sent" } });
  await handler(event());
  assert.equal(r.publishes.length, 0);
});
test("simulation can never publish external messages", async (ctx) => {
  const r = setup(ctx);
  await handler(event({ ...alert(), simulated: true }));
  assert.equal(r.publishes.length, 0);
});
test("a traveller record for another owner cannot receive this journey’s alert", async (ctx) => {
  const r = setup(ctx, {
    account: {
      ...user(),
      id: other,
      notifications: { ...user().notifications, topicArn: `${prefix}${other}` },
    },
  });
  await handler(event());
  assert.equal(r.publishes.length, 0);
  assert.equal(r.order[0], "skipped");
});
test("an arbitrary topic or shared fallback topic is never accepted", async (ctx) => {
  const r = setup(ctx, {
    account: {
      ...user(),
      notifications: {
        ...user().notifications,
        topicArn: "arn:aws:sns:ap-south-1:123456789012:global-alerts",
      },
    },
  });
  process.env.SNS_TOPIC_ARN =
    "arn:aws:sns:ap-south-1:123456789012:global-alerts";
  await handler(event());
  assert.equal(r.publishes.length, 0);
});
test("unverified accounts, opt-out, pending confirmation and suspended users cannot receive email", async (ctx) => {
  for (const account of [
    { ...user(), verified: false },
    { ...user(), status: "suspended" as const },
    { ...user(), notifications: { ...user().notifications, enabled: false } },
    {
      ...user(),
      notifications: { ...user().notifications, state: "pending" as const },
    },
  ]) {
    const r = setup(ctx, { account });
    await handler(event());
    assert.equal(r.publishes.length, 0);
    ctx.mock.restoreAll();
  }
});
test("SNS endpoint must still match the verified email at delivery time", async (ctx) => {
  const r = setup(ctx, {
    subscription: { ...attrs(), Endpoint: "someone-else@example.com" },
  });
  await handler(event());
  assert.equal(r.publishes.length, 0);
  assert.equal(r.order[0], "skipped");
});
test("pending SNS confirmation suppresses external delivery", async (ctx) => {
  const r = setup(ctx, {
    subscription: { ...attrs(), PendingConfirmation: "true" },
  });
  await handler(event());
  assert.equal(r.publishes.length, 0);
});
test("stopped journeys suppress queued email", async (ctx) => {
  const r = setup(ctx, { inactive: true });
  await handler(event());
  assert.equal(r.publishes.length, 0);
});
test("outdated alerts are not delivered as current warnings", async (ctx) => {
  const a = { ...alert(), at: new Date(Date.now() - 700000).toISOString() };
  const r = setup(ctx, { record: a });
  await handler(event(a));
  assert.equal(r.publishes.length, 0);
});
