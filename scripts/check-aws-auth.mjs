import { execFileSync } from "node:child_process";
import { parseArgs } from "node:util";
const { values } = parseArgs({
  options: {
    profile: { type: "string", default: "fog-mode" },
    region: { type: "string", default: "ap-south-1" },
    "expected-account-id": { type: "string" },
  },
});
const run = (args, region = values.region) =>
  JSON.parse(
    execFileSync(
      "aws",
      [
        ...args,
        "--profile",
        values.profile,
        "--region",
        region,
        "--no-cli-pager",
        "--output",
        "json",
      ],
      { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
    ),
  );
try {
  const identity = run(["sts", "get-caller-identity"]);
  console.log(
    `AWS profile: ${values.profile}; account: ${identity.Account}; region: ${values.region}`,
  );
  if (
    values["expected-account-id"] &&
    identity.Account !== values["expected-account-id"]
  )
    throw new Error(
      `Wrong AWS account: expected ${values["expected-account-id"]}, received ${identity.Account}. Select the matching CLI profile before provisioning.`,
    );
  try {
    run(["cognito-idp", "list-user-pools", "--max-results", "1"]);
    console.log(
      "Cognito API access is available. Deploy the Terraform authentication resources and configure DATA_MODE=aws before requesting real verification email.",
    );
  } catch (e) {
    const error = String(e.stderr || e.message);
    if (error.includes("SubscriptionRequiredException")) {
      console.error(
        "BLOCKED: AWS rejected Cognito access with SubscriptionRequiredException. No email has been sent.",
      );
      try {
        const plan = run(["freetier", "get-account-plan-state"], "us-east-1");
        console.log(
          `Account plan: ${plan.accountPlanType}; status: ${plan.accountPlanStatus}`,
        );
      } catch {}
      console.error(
        `Open https://${values.region}.console.aws.amazon.com/cognito/v2/idp/user-pools?region=${values.region} and complete any account/service activation prompts. If activation cannot be completed, contact AWS account support. A paid plan upgrade has not been requested.`,
      );
      process.exitCode = 2;
    } else {
      console.error("Cognito readiness check failed:", error.trim());
      process.exitCode = 1;
    }
  }
} catch (e) {
  console.error(
    "AWS login/profile check failed:",
    String(e.stderr || e.message).trim(),
  );
  process.exitCode = 1;
}
