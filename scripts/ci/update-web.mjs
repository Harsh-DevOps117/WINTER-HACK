import { releaseIsStable } from "./ecs-release-state.mjs";
import { execFileSync } from "node:child_process";
const image = process.argv[2];
if (!image || !process.env.WEB_SERVICE_ARN)
  throw new Error("Image and service are required");
const aws = (args) =>
  JSON.parse(
    execFileSync("aws", [...args, "--output", "json"], { encoding: "utf8" }),
  );
let service;
const deadline = Date.now() + 15 * 60000;
while (Date.now() < deadline) {
  service = aws([
    "ecs",
    "describe-express-gateway-service",
    "--service-arn",
    process.env.WEB_SERVICE_ARN,
  ]).service;
  if (/FAILED|ROLLBACK|DRAINING|INACTIVE/.test(service.status.statusCode))
    throw new Error("The existing service is not healthy");
  if (
    service.status.statusCode === "ACTIVE" &&
    service.activeConfigurations.length === 1
  ) {
    const current = aws([
      "ecs",
      "describe-services",
      "--cluster",
      service.cluster,
      "--services",
      service.serviceArn,
    ]).services[0];
    if (
      releaseIsStable(
        current,
        service.activeConfigurations[0].taskDefinitionArn,
      )
    )
      break;
  }
  console.log(
    "Waiting for the current infrastructure deployment to settle before publishing the image",
  );
  await new Promise((resolve) => setTimeout(resolve, 20000));
  service = undefined;
}
if (!service) throw new Error("Timed out waiting for the existing deployment");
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
