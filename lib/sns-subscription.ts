import {
  SNSClient,
  GetSubscriptionAttributesCommand,
  ListSubscriptionsByTopicCommand,
  type Subscription,
} from "@aws-sdk/client-sns";
/** Delivery is permitted only for the one confirmed email endpoint owned by this account. */
export async function confirmedEmailSubscription(
  sns: SNSClient,
  topicArn: string,
  subscriptionArn: string,
  email: string,
): Promise<boolean> {
  if (!subscriptionArn.startsWith(`${topicArn}:`)) return false;
  try {
    const { Attributes } = await sns.send(
      new GetSubscriptionAttributesCommand({
        SubscriptionArn: subscriptionArn,
      }),
    );
    if (
      Attributes?.PendingConfirmation !== "false" ||
      Attributes.TopicArn !== topicArn
    )
      return false;
    const subscriptions: Subscription[] = [];
    let cursor: string | undefined;
    do {
      const r = await sns.send(
        new ListSubscriptionsByTopicCommand({
          TopicArn: topicArn,
          NextToken: cursor,
        }),
      );
      subscriptions.push(...(r.Subscriptions || []));
      if (subscriptions.length > 1) return false;
      cursor = r.NextToken;
    } while (cursor);
    const sub = subscriptions[0];
    return (
      !!sub &&
      sub.SubscriptionArn === subscriptionArn &&
      sub.TopicArn === topicArn &&
      sub.Protocol === "email" &&
      sub.Endpoint?.toLowerCase() === email.toLowerCase()
    );
  } catch (e) {
    if (
      ["NotFoundException", "NotFound", "InvalidParameterException"].includes(
        (e as Error).name,
      )
    )
      return false;
    throw e;
  }
}
