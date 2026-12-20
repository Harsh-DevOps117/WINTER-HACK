import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
const plan = JSON.parse(readFileSync(process.argv[2], "utf8"));
let count = 0;
for (const resource of plan.resource_changes || []) {
  if (resource.change.actions.every((a) => a === "no-op" || a === "delete"))
    continue;
  for (const field of ["policy", "assume_role_policy"]) {
    if (
      !resource.type.startsWith("aws_iam_") &&
      !["aws_kms_key", "aws_sns_topic_policy"].includes(resource.type)
    )
      continue;
    if (resource.change.after_unknown?.[field])
      throw new Error(
        `Policy not yet resolvable: ${resource.address}.${field}. Provision dependencies first.`,
      );
    const document = resource.change.after?.[field];
    if (!document) continue;
    const identity =
      resource.type === "aws_iam_role_policy" ||
      resource.type === "aws_iam_policy";
    const args = [
      "accessanalyzer",
      "validate-policy",
      "--policy-type",
      identity ? "IDENTITY_POLICY" : "RESOURCE_POLICY",
      "--policy-document",
      document,
      "--output",
      "json",
    ];
    if (field === "assume_role_policy")
      args.push(
        "--validate-policy-resource-type",
        "AWS::IAM::AssumeRolePolicyDocument",
      );
    const { findings } = JSON.parse(
      execFileSync("aws", args, { encoding: "utf8" }),
    );
    count++;
    console.log(
      `${resource.address}.${field}: ${findings.length ? JSON.stringify(findings) : "no findings"}`,
    );
    if (
      findings.some((f) =>
        ["ERROR", "SECURITY_WARNING"].includes(f.findingType),
      )
    )
      throw new Error("IAM validation rejected the policy");
    for (const statement of JSON.parse(document).Statement) {
      const actions = [statement.Action].flat();
      const resources = [statement.Resource].flat();
      if (
        actions.some((a) =>
          /^(iam:(Put(Group|Role|User)Policy|CreatePolicy(Version)?|Attach(Group|Role|User)Policy)|iam:\*|sts:\*|organizations:\*)$/i.test(
            a,
          ),
        ) ||
        (resources.includes("*") &&
          (actions.includes("*") || actions.includes("iam:PassRole")))
      )
        throw new Error("Admin-equivalent permissions require separate review");
    }
  }
}
console.log(`Validated ${count} policy documents with IAM Access Analyzer.`);
