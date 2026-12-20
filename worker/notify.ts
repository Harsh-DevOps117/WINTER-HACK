import {
  SNSClient,
  PublishCommand,
  GetSubscriptionAttributesCommand,
} from "@aws-sdk/client-sns";
import { GetCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { unmarshall, type NativeAttributeValue } from "@aws-sdk/util-dynamodb";
import type { AttributeValue } from "@aws-sdk/client-dynamodb";
import { db, table, journeyKey } from "../lib/aws";
import { accountKey } from "../lib/accounts";
import { confirmedEmailSubscription } from "../lib/sns-subscription";
import { recipientTopic } from "../lib/recipients";
import type { Alert, Traveller, Journey } from "../lib/types";
const sns = new SNSClient({});
type StreamRecord = {
  eventID: string;
  dynamodb?: {
    SequenceNumber?: string;
    NewImage?: Record<string, AttributeValue>;
  };
};
export async function handler(event: { Records: StreamRecord[] }) {
  const batchItemFailures: { itemIdentifier: string }[] = [];
  for (const record of event.Records) {
    try {
      if (!record.dynamodb?.NewImage) continue;
      const item = unmarshall(record.dynamodb.NewImage) as Record<
        string,
        NativeAttributeValue
      >;
      const source = item.value as unknown as Alert;
      if (
        item.kind !== "alert" ||
        source.simulated ||
        source.delivery !== "pending"
      )
        continue;
      const key = { pk: item.pk, sk: item.sk };
      const current = await db.send(
        new GetCommand({ TableName: table(), Key: key, ConsistentRead: true }),
      );
      const alert = current.Item?.value as Alert | undefined;
      if (!alert || alert.simulated || alert.delivery !== "pending") continue;
      if (
        item.pk !== `OWNER#${alert.ownerId}` ||
        alert.ownerId !== source.ownerId
      )
        throw new Error("Outbox ownership mismatch.");
      const mark = async (delivery: "sent" | "skipped", reason: string) =>
        db.send(
          new UpdateCommand({
            TableName: table(),
            Key: key,
            UpdateExpression:
              "SET #value.#delivery = :delivery, #value.deliveryReason = :reason",
            ConditionExpression: "#value.#delivery = :pending",
            ExpressionAttributeNames: {
              "#value": "value",
              "#delivery": "delivery",
            },
            ExpressionAttributeValues: {
              ":delivery": delivery,
              ":reason": reason,
              ":pending": "pending",
            },
          }),
        );
      const [accountResult, journeyResult] = await Promise.all([
        db.send(
          new GetCommand({
            TableName: table(),
            Key: accountKey(alert.ownerId),
            ConsistentRead: true,
          }),
        ),
        db.send(
          new GetCommand({
            TableName: table(),
            Key: journeyKey(alert.ownerId, alert.journeyId),
            ConsistentRead: true,
          }),
        ),
      ]);
      const user = accountResult.Item?.value as Traveller | undefined;
      const journey = journeyResult.Item?.value as Journey | undefined;
      const topic = recipientTopic(
        user,
        alert.ownerId,
        process.env.SNS_USER_TOPIC_PREFIX,
      );
      if (
        !topic ||
        !journey ||
        journey.ownerId !== alert.ownerId ||
        !journey.active ||
        !journey.alertsEnabled
      ) {
        await mark(
          "skipped",
          "Email consent, verification, or journey monitoring is inactive.",
        );
        continue;
      }
      if (
        alert.expiresAt < Date.now() / 1000 ||
        Date.now() - Date.parse(alert.at) > 600000
      ) {
        await mark(
          "skipped",
          "Alert is too old to deliver as a current warning.",
        );
        continue;
      }
      if (!user!.notifications.subscriptionArn?.startsWith(`${topic}:`)) {
        await mark("skipped", "No matching email subscription.");
        continue;
      }
      if (
        !(await confirmedEmailSubscription(
          sns,
          topic,
          user!.notifications.subscriptionArn!,
          user!.email,
        ))
      ) {
        await mark(
          "skipped",
          "The private email subscription is unconfirmed or does not match this account.",
        );
        continue;
      }
      await sns.send(
        new PublishCommand({
          TopicArn: topic,
          Subject: `Fog Mode: ${alert.title}`.slice(0, 100),
          Message: `${alert.message}\n\nAlert ID: ${alert.id}\nLast assessed: ${alert.at}\nTrain information may lag. Verify station announcements.`,
          MessageAttributes: {
            ownerId: { DataType: "String", StringValue: alert.ownerId },
          },
        }),
      );
      await mark("sent", "Published to the traveller’s own SNS topic.");
    } catch (e) {
      if ((e as Error).name === "ConditionalCheckFailedException") continue;
      console.error("Alert delivery failed", {
        eventID: record.eventID,
        error: (e as Error).name,
      });
      batchItemFailures.push({
        itemIdentifier: record.dynamodb?.SequenceNumber || record.eventID,
      });
    }
  }
  return { batchItemFailures };
}
