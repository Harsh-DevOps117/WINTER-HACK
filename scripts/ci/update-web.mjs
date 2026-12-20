import { execFileSync } from "node:child_process";
const image = process.argv[2];
if (!image || !process.env.WEB_SERVICE_ARN)
  throw new Error("Image and service are required");
const aws = (args) =>
  JSON.parse(
    execFileSync("aws", [...args, "--output", "json"], { encoding: "utf8" }),
  );
const { service } = aws([
  "ecs",
  "describe-express-gateway-service",
  "--service-arn",
  process.env.WEB_SERVICE_ARN,
]);
if (
  service.status.statusCode !== "ACTIVE" ||
  service.activeConfigurations.length !== 1
)
  throw new Error("Service must be stable before a release");
const primaryContainer = {
  ...service.activeConfigurations[0].primaryContainer,
  image,
};
// Preserve port, environment and SSM references when replacing the container image.
const result = aws([
  "ecs",
  "update-express-gateway-service",
  "--service-arn",
  process.env.WEB_SERVICE_ARN,
  "--primary-container",
  JSON.stringify(primaryContainer),
]);
console.log(`Release accepted: ${result.service.status.statusCode}`);
