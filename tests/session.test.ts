import { test } from "node:test";
import assert from "node:assert/strict";
import { sign, verify } from "../lib/session";
test("session signatures detect tampering", () => {
  const signed = sign("owner");
  assert.equal(verify(signed), "owner");
  assert.equal(verify(signed.replace("owner", "other")), null);
  assert.equal(verify("owner.123"), null);
  assert.equal(verify(undefined), null);
});
