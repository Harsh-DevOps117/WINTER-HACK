import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
export const db = DynamoDBDocumentClient.from(
  new DynamoDBClient({ region: process.env.AWS_REGION || "ap-south-1" }),
  { marshallOptions: { removeUndefinedValues: true } },
);
export const table = () => {
  if (!process.env.DYNAMODB_TABLE)
    throw new Error("DYNAMODB_TABLE is required.");
  return process.env.DYNAMODB_TABLE;
};
export const journeyKey = (ownerId: string, id: string) => ({
  pk: `OWNER#${ownerId}`,
  sk: `JOURNEY#${id}`,
});
export const shard = (id: string) =>
  `DUE#${parseInt(id.replace(/-/g, "").slice(0, 4), 16) % 4}`;
