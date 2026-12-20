/** Runtime-only configuration: requesting real email must never fall back to a demo code. */
export function authMode(
  env: Record<string, string | undefined> = process.env,
) {
  const aws = env.DATA_MODE === "aws";
  const demo = !aws && env.REQUIRE_REAL_EMAIL !== "true";
  const ready =
    demo ||
    (aws &&
      Boolean(
        env.COGNITO_USER_POOL_ID &&
        env.COGNITO_CLIENT_ID &&
        env.DYNAMODB_TABLE &&
        env.SESSION_SECRET,
      ));
  return { demo, ready, requiresSetup: !ready };
}
