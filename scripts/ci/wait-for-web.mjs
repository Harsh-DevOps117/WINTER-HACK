import { execFileSync } from "node:child_process";
const expectedImage = process.argv[2];
if (!expectedImage || !process.env.WEB_SERVICE_ARN)
  throw new Error("Release and service are required");
const deadline = Date.now() + 25 * 60_000;
while (Date.now() < deadline) {
  const { service } = JSON.parse(
    execFileSync(
      "aws",
      [
        "ecs",
        "describe-express-gateway-service",
        "--service-arn",
        process.env.WEB_SERVICE_ARN,
        "--output",
        "json",
      ],
      { encoding: "utf8" },
    ),
  );
  const status = service.status.statusCode;
  console.log(`Web deployment: ${status}`);
  if (/FAILED|ROLLBACK|DRAINING|INACTIVE/.test(status))
    throw new Error(service.status.statusReason || status);
  const configurations = service.activeConfigurations || [];
  if (
    status === "ACTIVE" &&
    configurations.length === 1 &&
    configurations[0].primaryContainer.image === expectedImage
  ) {
    const deployment = JSON.parse(
      execFileSync(
        "aws",
        [
          "ecs",
          "describe-services",
          "--cluster",
          service.cluster,
          "--services",
          service.serviceArn,
          "--output",
          "json",
        ],
        { encoding: "utf8" },
      ),
    ).services[0];
    if (
      !deployment ||
      deployment.desiredCount < 1 ||
      deployment.runningCount !== deployment.desiredCount ||
      deployment.pendingCount !== 0 ||
      deployment.deployments.length !== 1 ||
      deployment.taskDefinition !== configurations[0].taskDefinitionArn
    ) {
      console.log("Waiting for ECS tasks to run the expected revision");
      await new Promise((resolve) => setTimeout(resolve, 20_000));
      continue;
    }
    const endpoint = configurations[0].ingressPaths.find(
      (p) => p.accessType === "PUBLIC",
    )?.endpoint;
    if (!endpoint) throw new Error("No public HTTPS endpoint");
    const base = endpoint.startsWith("https://")
      ? endpoint
      : `https://${endpoint}`;
    try {
      for (const path of ["/api/health", "/login", "/signup"]) {
        const response = await fetch(new URL(path, base), {
          signal: AbortSignal.timeout(15_000),
          redirect: "follow",
        });
        if (!response.ok) throw new Error(`${path}: HTTP ${response.status}`);
        const text = await response.text();
        if (path === "/api/health" && JSON.parse(text).status !== "ok")
          throw new Error("Health check failed");
        if (
          path !== "/api/health" &&
          /Demo verification code|Continue exploring the demo/.test(text)
        )
          throw new Error("Demo mode detected in production");
      }
    } catch (error) {
      console.log(`HTTPS not ready: ${error.message}; retrying`);
      await new Promise((resolve) => setTimeout(resolve, 20_000));
      continue;
    }
    console.log(`Deployed and checked: ${base}`);
    if (process.env.GITHUB_STEP_SUMMARY) {
      const { appendFileSync } = await import("node:fs");
      appendFileSync(
        process.env.GITHUB_STEP_SUMMARY,
        `### Fog Mode deployed\n\n[Open application](${base})\n\nImage: \`${expectedImage}\`\n\nHealth, login and signup smoke checks passed.\n`,
      );
    }
    process.exit(0);
  }
  await new Promise((resolve) => setTimeout(resolve, 20_000));
}
throw new Error(
  "Timed out waiting for the expected image; inspect ECS before retrying",
);
