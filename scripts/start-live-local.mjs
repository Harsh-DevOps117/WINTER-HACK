import { execFileSync, spawn } from "node:child_process";
import { parseArgs } from "node:util";
import { mkdir, readFile, writeFile, access } from "node:fs/promises";
import { resolve } from "node:path";
import { randomBytes } from "node:crypto";
const { values } = parseArgs({
  options: {
    profile: { type: "string", default: "fog-mode-live" },
    region: { type: "string", default: "ap-south-1" },
    "expected-account-id": { type: "string" },
    terraform: {
      type: "string",
      default: process.env.TERRAFORM_BIN || "terraform",
    },
    port: { type: "string", default: "3000" },
  },
});
if (
  !values["expected-account-id"] ||
  !/^\d{12}$/.test(values["expected-account-id"])
)
  throw new Error(
    "Pass --expected-account-id with the account ID verified in your AWS console.",
  );
const aws = (args) =>
  JSON.parse(
    execFileSync(
      "aws",
      [
        ...args,
        "--profile",
        values.profile,
        "--region",
        values.region,
        "--no-cli-pager",
        "--output",
        "json",
      ],
      { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
    ),
  );
const identity = aws(["sts", "get-caller-identity"]);
if (identity.Account !== values["expected-account-id"])
  throw new Error(
    `Profile uses account ${identity.Account}; expected ${values["expected-account-id"]}. No server was started.`,
  );
const outputs = JSON.parse(
  execFileSync(
    "python3",
    [
      "scripts/terraform-profile.py",
      values.profile,
      "-chdir=terraform",
      "output",
      "-json",
    ],
    {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      env: { ...process.env, TERRAFORM_BIN: values.terraform },
    },
  ),
);
const poolId = outputs.cognito_user_pool_id?.value;
const clientId = outputs.cognito_client_id?.value;
const table = outputs.table_name?.value;
if (!poolId || !clientId || !table)
  throw new Error(
    "Deploy the Terraform authentication resources before starting live local mode.",
  );
const { UserPool } = aws([
  "cognito-idp",
  "describe-user-pool",
  "--user-pool-id",
  poolId,
]);
if (UserPool.Arn.split(":")[4] !== identity.Account)
  throw new Error("Cognito pool belongs to a different AWS account.");
const { UserPoolClient } = aws([
  "cognito-idp",
  "describe-user-pool-client",
  "--user-pool-id",
  poolId,
  "--client-id",
  clientId,
]);
if (UserPoolClient.GenerateSecret || UserPoolClient.ClientSecret)
  throw new Error("This application expects a public Cognito app client.");
aws(["dynamodb", "describe-table", "--table-name", table]);
await access(".next/standalone/server.js");
await mkdir(".data", { recursive: true });
const secretPath = resolve(".data/live-local-session-secret");
let secret;
try {
  secret = (await readFile(secretPath, "utf8")).trim();
} catch (e) {
  if (e.code !== "ENOENT") throw e;
  secret = randomBytes(48).toString("hex");
  await writeFile(secretPath, secret, { mode: 0o600, flag: "wx" });
}
if (!/^[a-f0-9]{96}$/.test(secret))
  throw new Error("The local session signing secret is invalid.");
const env = {
  ...process.env,
  NODE_ENV: "production",
  HOSTNAME: "127.0.0.1",
  PORT: values.port,
  DATA_MODE: "aws",
  REQUIRE_REAL_EMAIL: "true",
  AWS_PROFILE: values.profile,
  AWS_REGION: values.region,
  DYNAMODB_TABLE: table,
  COGNITO_USER_POOL_ID: poolId,
  COGNITO_CLIENT_ID: clientId,
  SESSION_SECRET: secret,
  TRAIN_PROVIDER: process.env.TRAIN_PROVIDER || "disabled",
};
console.log(
  `Live Cognito verification is configured for account ${identity.Account}. Open http://localhost:${values.port}/signup. Credentials stay in the local AWS profile; no AWS keys were copied into application files.`,
);
console.log(
  "This starts account verification and DynamoDB storage. Scheduled train monitoring and SNS journey delivery require their separate deployment.",
);
const child = spawn(process.execPath, [".next/standalone/server.js"], {
  env,
  stdio: "inherit",
});
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () => child.kill(signal));
child.on("error", (e) => {
  console.error(e.message);
  process.exit(1);
});
child.on("exit", (code) => process.exit(code ?? 0));
