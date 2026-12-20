import test from "node:test";
import assert from "node:assert/strict";
import { releaseIsStable } from "../scripts/ci/ecs-release-state.mjs";

// Shape observed from DescribeServices on a completed ECS Express canary:
// taskDefinition is present only on deployments[0], not the service itself.
const definition = "arn:aws:ecs:ap-south-1:123456789012:task-definition/web:3";
const service = {
  desiredCount: 1,
  runningCount: 1,
  pendingCount: 0,
  deployments: [
    {
      status: "PRIMARY",
      rolloutState: "COMPLETED",
      taskDefinition: definition,
    },
  ],
};
test("ECS Express completed canary is stable without a service-level task definition", () => {
  assert.equal("taskDefinition" in service, false);
  assert.equal(releaseIsStable(service, definition), true);
});
test("a stable old task revision cannot satisfy a new release", () => {
  assert.equal(releaseIsStable(service, definition.replace(":3", ":4")), false);
});
test("pending tasks and an unfinished or overlapping rollout cannot finish a release", () => {
  assert.equal(
    releaseIsStable({ ...service, pendingCount: 1 }, definition),
    false,
  );
  assert.equal(
    releaseIsStable(
      {
        ...service,
        deployments: [
          { ...service.deployments[0], rolloutState: "IN_PROGRESS" },
        ],
      },
      definition,
    ),
    false,
  );
  assert.equal(
    releaseIsStable(
      {
        ...service,
        deployments: [
          ...service.deployments,
          {
            status: "ACTIVE",
            rolloutState: "COMPLETED",
            taskDefinition: definition,
          },
        ],
      },
      definition,
    ),
    false,
  );
  assert.equal(releaseIsStable(undefined, definition), false);
});
