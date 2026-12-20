import {
  SSMClient,
  GetParameterCommand,
  PutParameterCommand,
} from "@aws-sdk/client-ssm";
import { randomBytes } from "node:crypto";
const environment = process.argv[2] || "dev";
if (!/^[a-z][a-z0-9-]{1,15}$/.test(environment))
  throw new Error("Invalid environment");
const Name = `/fog-mode/${environment}/session-secret`;
const client = new SSMClient({
  region: process.env.AWS_REGION || "ap-south-1",
});
try {
  await client.send(new GetParameterCommand({ Name }));
  console.log(`Existing session secret preserved: ${Name}`);
} catch (error) {
  if (error.name !== "ParameterNotFound") throw error;
  await client.send(
    new PutParameterCommand({
      Name,
      Type: "SecureString",
      Value: randomBytes(48).toString("hex"),
      Overwrite: false,
    }),
  );
  console.log(`Session secret created in SSM: ${Name}`);
}
