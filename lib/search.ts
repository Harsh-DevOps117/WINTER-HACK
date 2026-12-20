import { UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { db, table } from "./aws";
import { isDemo } from "./accounts";
import { searchTrainOptions, istDate } from "./provider";
import { z } from "zod";
import type { Leg } from "./types";
const code = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{2,6}$/, "Use 2–6 letter station codes.");
export const searchSchema = z
  .object({
    from: code,
    via: code,
    to: code,
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  })
  .superRefine((v, ctx) => {
    const stamp = Date.parse(`${v.date}T00:00:00+05:30`);
    const today = Date.parse(
      `${istDate(new Date().toISOString())}T00:00:00+05:30`,
    );
    if (
      !Number.isFinite(stamp) ||
      stamp < today ||
      stamp > today + 6 * 86400000
    )
      ctx.addIssue({
        code: "custom",
        message: "Choose a date within the next seven days.",
      });
    if (v.from === v.via || v.via === v.to || v.from === v.to)
      ctx.addIssue({
        code: "custom",
        message: "Choose three different stations.",
      });
  });
export type ConnectionOption = {
  first: Leg;
  second: Leg;
  transferMinutes: number;
};
export async function findConnections(
  ownerId: string,
  input: z.infer<typeof searchSchema>,
): Promise<ConnectionOption[]> {
  if (isDemo()) {
    const t = (clock: string) =>
      new Date(`${input.date}T${clock}:00+05:30`).toISOString();
    return [0, 1]
      .map((offset) => ({
        first: {
          number: offset ? "11007" : "12124",
          name: offset ? "Morning Intercity" : "First leg express",
          from: input.from,
          fromCode: input.from,
          to: input.via,
          toCode: input.via,
          departureAt: t(offset ? "10:00" : "08:00"),
          arrivalAt: t(offset ? "12:15" : "10:15"),
        },
        second: {
          number: offset ? "12137" : "12109",
          name: offset ? "Afternoon Express" : "Connecting express",
          from: input.via,
          fromCode: input.via,
          to: input.to,
          toCode: input.to,
          departureAt: t(offset ? "13:00" : "11:00"),
          arrivalAt: t(offset ? "16:00" : "14:00"),
        },
        transferMinutes: 45,
      }))
      .filter((c) => Date.parse(c.second.departureAt) > Date.now());
  }
  const bucket = Math.floor(Date.now() / 60000);
  try {
    await db.send(
      new UpdateCommand({
        TableName: table(),
        Key: { pk: `RATE#${ownerId}`, sk: `SEARCH#${bucket}` },
        UpdateExpression:
          "SET #count = if_not_exists(#count,:zero) + :one, expiresAt = :ttl",
        ConditionExpression: "attribute_not_exists(#count) OR #count < :limit",
        ExpressionAttributeNames: { "#count": "count" },
        ExpressionAttributeValues: {
          ":zero": 0,
          ":one": 1,
          ":limit": 2,
          ":ttl": Math.floor(Date.now() / 1000) + 120,
        },
      }),
    );
  } catch (e) {
    if ((e as Error).name === "ConditionalCheckFailedException")
      throw new Error("Please wait a minute before searching again.");
    throw e;
  }
  const [first, second] = await Promise.all([
    searchTrainOptions(input.from, input.via, input.date),
    searchTrainOptions(input.via, input.to, input.date),
  ]);
  return first
    .flatMap((a) =>
      second
        .filter((b) => Date.parse(b.departureAt) > Date.parse(a.arrivalAt))
        .map((b) => ({
          first: a,
          second: b,
          transferMinutes: Math.floor(
            (Date.parse(b.departureAt) - Date.parse(a.arrivalAt)) / 60000,
          ),
        })),
    )
    .filter(
      (c) =>
        c.transferMinutes >= 15 &&
        c.transferMinutes <= 180 &&
        Date.parse(c.second.departureAt) > Date.now(),
    )
    .sort(
      (a, b) => Date.parse(a.second.arrivalAt) - Date.parse(b.second.arrivalAt),
    )
    .slice(0, 6);
}
