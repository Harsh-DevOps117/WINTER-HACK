"use server";
import {
  SNSClient,
  CreateTopicCommand,
  SubscribeCommand,
  GetSubscriptionAttributesCommand,
} from "@aws-sdk/client-sns";
import { revalidatePath } from "next/cache";
import { confirmedEmailSubscription } from "@/lib/sns-subscription";
import { requireUser } from "@/lib/auth";
import { isDemo, saveTraveller } from "@/lib/accounts";
const sns = new SNSClient({ region: process.env.AWS_REGION || "ap-south-1" });
export async function notificationAction(
  action: "enable" | "disable" | "check" | "demo-confirm",
): Promise<{ error?: string; success?: boolean }> {
  const user = await requireUser();
  try {
    if (action === "disable") {
      await saveTraveller(
        {
          ...user,
          notifications: { ...user.notifications, enabled: false },
          revision: user.revision + 1,
        },
        user.revision,
      );
    } else if (action === "demo-confirm") {
      if (!isDemo())
        return { error: "Demo confirmation is unavailable in live mode." };
      if (user.notifications.state !== "pending")
        return { error: "Request a subscription first." };
      await saveTraveller(
        {
          ...user,
          notifications: {
            ...user.notifications,
            enabled: true,
            state: "confirmed",
          },
          revision: user.revision + 1,
        },
        user.revision,
      );
    } else if (action === "check") {
      if (isDemo())
        return {
          error:
            "Use Simulate confirmation in demo mode. No confirmation email is sent.",
        };
      if (!user.notifications.subscriptionArn)
        return { error: "Enable email alerts first." };
      if (
        !user.notifications.topicArn ||
        !(await confirmedEmailSubscription(
          sns,
          user.notifications.topicArn,
          user.notifications.subscriptionArn,
          user.email,
        ))
      )
        return {
          error:
            "Confirmation is still pending. Open the AWS confirmation email, then check again.",
        };
      await saveTraveller(
        {
          ...user,
          notifications: {
            ...user.notifications,
            enabled: true,
            state: "confirmed",
          },
          revision: user.revision + 1,
        },
        user.revision,
      );
    } else if (action === "enable") {
      if (
        user.notifications.enabled &&
        user.notifications.state === "confirmed"
      )
        return { success: true };
      if (
        user.notifications.requestedAt &&
        Date.now() - Date.parse(user.notifications.requestedAt) < 60000
      )
        return {
          error: "Please wait a minute before requesting another confirmation.",
        };
      const claimed = {
        ...user,
        revision: user.revision + 1,
        notifications: {
          ...user.notifications,
          enabled: false,
          requestedAt: new Date().toISOString(),
        },
      };
      await saveTraveller(claimed, user.revision);
      if (isDemo()) {
        await saveTraveller(
          {
            ...claimed,
            revision: claimed.revision + 1,
            notifications: {
              ...claimed.notifications,
              enabled: true,
              state: "pending",
            },
          },
          claimed.revision,
        );
      } else {
        if (!process.env.SNS_USER_TOPIC_PREFIX || !process.env.SNS_KMS_KEY_ARN)
          throw new Error("Notification configuration is unavailable.");
        const topicArn = `${process.env.SNS_USER_TOPIC_PREFIX}${user.id}`;
        const r = await sns.send(
          new CreateTopicCommand({
            Name: topicArn.split(":").pop()!,
            Attributes: { KmsMasterKeyId: process.env.SNS_KMS_KEY_ARN },
          }),
        );
        if (r.TopicArn !== topicArn)
          throw new Error("Unexpected topic identity.");
        const subscription = await sns.send(
          new SubscribeCommand({
            TopicArn: topicArn,
            Protocol: "email",
            Endpoint: user.email,
            ReturnSubscriptionArn: true,
          }),
        );
        if (
          !subscription.SubscriptionArn ||
          !subscription.SubscriptionArn.startsWith(`${topicArn}:`)
        )
          throw new Error("No subscription identity was returned.");
        await saveTraveller(
          {
            ...claimed,
            revision: claimed.revision + 1,
            notifications: {
              enabled: true,
              state: "pending",
              requestedAt: claimed.notifications.requestedAt,
              topicArn,
              subscriptionArn: subscription.SubscriptionArn,
            },
          },
          claimed.revision,
        );
      }
    } else return { error: "Unknown notification action." };
    revalidatePath("/", "layout");
    return { success: true };
  } catch (e) {
    console.error("Notification preference failed", {
      error: (e as Error).name,
    });
    return {
      error: "Could not update email alerts. Refresh the page and try again.",
    };
  }
}
