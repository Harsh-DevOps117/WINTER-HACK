// ECS canary services expose the task definition on the PRIMARY deployment;
// the service-level taskDefinition can be absent even after a successful rollout.
export function releaseIsStable(service, expectedTaskDefinition) {
  const primary = service?.deployments?.find((d) => d.status === "PRIMARY");
  return Boolean(
    service &&
    service.desiredCount > 0 &&
    service.runningCount === service.desiredCount &&
    service.pendingCount === 0 &&
    service.deployments.length === 1 &&
    primary?.rolloutState === "COMPLETED" &&
    primary.taskDefinition === expectedTaskDefinition,
  );
}
