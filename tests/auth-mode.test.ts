import { test } from "node:test";
import assert from "node:assert/strict";
import { authMode } from "../lib/auth-mode";
test("explicit demo mode stays available for isolated development", () =>
  assert.deepEqual(
    authMode({ DATA_MODE: "demo", REQUIRE_REAL_EMAIL: "false" }),
    { demo: true, ready: true, requiresSetup: false },
  ));
test("requiring real email never falls back to a generated demo code", () =>
  assert.deepEqual(
    authMode({ DATA_MODE: "demo", REQUIRE_REAL_EMAIL: "true" }),
    { demo: false, ready: false, requiresSetup: true },
  ));
test("incomplete AWS auth configuration fails closed", () => {
  assert.equal(authMode({ DATA_MODE: "aws" }).ready, false);
  assert.equal(
    authMode({
      DATA_MODE: "aws",
      COGNITO_CLIENT_ID: "client",
      COGNITO_USER_POOL_ID: "pool",
    }).ready,
    false,
  );
});
test("complete AWS configuration enables real account verification without demo credentials", () =>
  assert.deepEqual(
    authMode({
      DATA_MODE: "aws",
      COGNITO_USER_POOL_ID: "pool",
      COGNITO_CLIENT_ID: "client",
      DYNAMODB_TABLE: "table",
      SESSION_SECRET: "test-only-secret",
    }),
    { demo: false, ready: true, requiresSetup: false },
  ));
